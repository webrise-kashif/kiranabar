import { createHash } from "node:crypto";
import { BadRequestException } from "@nestjs/common";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AppConfigService } from "../config/app-config.service";
import type { EmailService } from "../email/email.service";
import { DEFAULT_STORE_CONTACT } from "../email/store-details";
import type { PrismaService } from "../prisma/prisma.service";
import type { StoreContactService } from "../settings/store-contact.service";
import type { PasswordService } from "./password.service";
import { PasswordResetService } from "./password-reset.service";
import type { RefreshTokenService } from "./refresh-token.service";

const CUSTOMER = { id: "user-1", email: "ayesha@example.com", role: "CUSTOMER" };
const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");

function buildDeps() {
  const prisma = {
    user: { findUnique: vi.fn().mockResolvedValue(CUSTOMER), update: vi.fn() },
    passwordResetToken: {
      findFirst: vi.fn().mockResolvedValue(null),
      findUnique: vi.fn().mockResolvedValue(null),
      create: vi.fn(),
      updateMany: vi.fn(),
    },
    $transaction: vi.fn(),
  };
  const email = { send: vi.fn().mockResolvedValue(undefined) };
  const config = { storeUrl: "https://kiranabar.pk", adminUrl: "https://admin.kiranabar.pk" };
  const contact = { get: vi.fn().mockResolvedValue(DEFAULT_STORE_CONTACT) };
  const passwords = { hash: vi.fn().mockResolvedValue("new-hash") };
  const refreshTokens = { revokeAllForUser: vi.fn() };
  return { prisma, email, config, contact, passwords, refreshTokens };
}

function build(deps: ReturnType<typeof buildDeps>) {
  return new PasswordResetService(
    deps.prisma as unknown as PrismaService,
    deps.passwords as unknown as PasswordService,
    deps.refreshTokens as unknown as RefreshTokenService,
    deps.email as unknown as EmailService,
    deps.contact as unknown as StoreContactService,
    deps.config as unknown as AppConfigService,
  );
}

/** The token in the link that was emailed. */
function emailedToken(deps: ReturnType<typeof buildDeps>): string {
  const text: string = deps.email.send.mock.calls[0]?.[0].text ?? "";
  return text.match(/token=([0-9a-f]+)/)?.[1] ?? "";
}

describe("PasswordResetService", () => {
  let deps: ReturnType<typeof buildDeps>;
  let service: PasswordResetService;

  beforeEach(() => {
    deps = buildDeps();
    service = build(deps);
  });

  describe("request", () => {
    it("does nothing for an email with no account", async () => {
      deps.prisma.user.findUnique.mockResolvedValue(null);

      await service.request("nobody@example.com");

      expect(deps.prisma.passwordResetToken.create).not.toHaveBeenCalled();
      expect(deps.email.send).not.toHaveBeenCalled();
    });

    it("emails a link with a long random token, storing only its hash, for an hour", async () => {
      const before = Date.now();

      await service.request(CUSTOMER.email);

      const token = emailedToken(deps);
      expect(token).toMatch(/^[0-9a-f]{64}$/);
      const { data } = deps.prisma.passwordResetToken.create.mock.calls[0]?.[0] ?? {};
      expect(data.userId).toBe(CUSTOMER.id);
      expect(data.tokenHash).toBe(sha256(token));
      expect(JSON.stringify(data)).not.toContain(token);
      const expiresIn = data.expiresAt.getTime() - before;
      expect(expiresIn).toBeGreaterThanOrEqual(60 * 60_000);
      expect(expiresIn).toBeLessThan(60 * 60_000 + 5_000);
    });

    it("links a customer to the store and staff to the admin", async () => {
      await service.request(CUSTOMER.email);
      expect(deps.email.send.mock.calls[0]?.[0].text).toContain(
        "https://kiranabar.pk/reset-password?token=",
      );

      deps.email.send.mockClear();
      deps.prisma.user.findUnique.mockResolvedValue({ ...CUSTOMER, role: "SUPER_ADMIN" });
      await service.request(CUSTOMER.email);
      expect(deps.email.send.mock.calls[0]?.[0].text).toContain(
        "https://admin.kiranabar.pk/reset-password?token=",
      );
    });

    it("doesn't send another link while one was sent in the last 2 minutes", async () => {
      deps.prisma.passwordResetToken.findFirst.mockResolvedValue({ id: "recent" });

      await service.request(CUSTOMER.email);

      const { where } = deps.prisma.passwordResetToken.findFirst.mock.calls[0]?.[0] ?? {};
      expect(where.userId).toBe(CUSTOMER.id);
      const window = Date.now() - where.createdAt.gte.getTime();
      expect(window).toBeGreaterThanOrEqual(2 * 60_000);
      expect(window).toBeLessThan(2 * 60_000 + 5_000);
      expect(deps.email.send).not.toHaveBeenCalled();
    });

    it("doesn't tell the caller when the email couldn't be sent (the email log has it)", async () => {
      deps.email.send.mockRejectedValue(new Error("SMTP down"));

      await expect(service.request(CUSTOMER.email)).resolves.toBeUndefined();
    });
  });

  describe("reset", () => {
    it("rejects a link it doesn't know", async () => {
      await expect(service.reset("f".repeat(64), "new password 1")).rejects.toThrow(
        new BadRequestException(
          "This reset link has expired or was already used. Ask for a new one.",
        ),
      );
      expect(deps.passwords.hash).not.toHaveBeenCalled();
    });
  });
});
