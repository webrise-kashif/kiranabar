import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PrismaService } from "../prisma/prisma.service";
import { DEFAULT_EMAIL_WORDING } from "./email-wording";
import { EmailWordingService } from "./email-wording.service";

const SHIPPED = {
  subject: "{order} has left our shop",
  heading: "Good news, {name}",
  message: "It's with the courier.",
};

describe("EmailWordingService", () => {
  let prisma: {
    emailWording: {
      findMany: ReturnType<typeof vi.fn>;
      findUnique: ReturnType<typeof vi.fn>;
      upsert: ReturnType<typeof vi.fn>;
      deleteMany: ReturnType<typeof vi.fn>;
    };
  };
  let service: EmailWordingService;

  beforeEach(() => {
    prisma = {
      emailWording: {
        findMany: vi.fn().mockResolvedValue([{ kind: "ORDER_SHIPPED", ...SHIPPED }]),
        findUnique: vi.fn().mockResolvedValue(null),
        upsert: vi.fn().mockResolvedValue({ kind: "ORDER_SHIPPED", ...SHIPPED }),
        deleteMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
    };
    service = new EmailWordingService(prisma as unknown as PrismaService);
  });

  it("lists every customer email: the staff's wording where they changed it, the default elsewhere", async () => {
    const list = await service.list();

    expect(list.map((email) => [email.kind, email.isDefault])).toEqual([
      ["ORDER_PLACED", true],
      ["ORDER_CONFIRMED", true],
      ["ORDER_SHIPPED", false],
      ["ORDER_DELIVERED", true],
      ["ORDER_CANCELLED", true],
      ["REVIEW_REMINDER", true],
      ["REFUND_SENT", true],
    ]);
    expect(list[2]).toEqual({ kind: "ORDER_SHIPPED", isDefault: false, ...SHIPPED });
    expect(list[0]).toEqual({
      kind: "ORDER_PLACED",
      isDefault: true,
      ...DEFAULT_EMAIL_WORDING.ORDER_PLACED,
    });
  });

  it("saves new wording for one email", async () => {
    const saved = await service.update("ORDER_SHIPPED", SHIPPED);

    expect(prisma.emailWording.upsert).toHaveBeenCalledWith({
      where: { kind: "ORDER_SHIPPED" },
      create: { kind: "ORDER_SHIPPED", ...SHIPPED },
      update: SHIPPED,
    });
    expect(saved).toEqual({ kind: "ORDER_SHIPPED", isDefault: false, ...SHIPPED });
  });

  it("goes back to the default by forgetting the staff's wording", async () => {
    const reset = await service.reset("ORDER_SHIPPED");

    expect(prisma.emailWording.deleteMany).toHaveBeenCalledWith({
      where: { kind: "ORDER_SHIPPED" },
    });
    expect(reset).toEqual({
      kind: "ORDER_SHIPPED",
      isDefault: true,
      ...DEFAULT_EMAIL_WORDING.ORDER_SHIPPED,
    });
  });

  it("gives the wording to send: the staff's, or the default", async () => {
    prisma.emailWording.findUnique.mockResolvedValueOnce({ kind: "ORDER_SHIPPED", ...SHIPPED });
    expect(await service.forKind("ORDER_SHIPPED")).toEqual(SHIPPED);
    expect(await service.forKind("ORDER_DELIVERED")).toEqual(DEFAULT_EMAIL_WORDING.ORDER_DELIVERED);
  });

  it("falls back to the default when the wording can't be loaded, so the email still goes", async () => {
    prisma.emailWording.findUnique.mockRejectedValue(new Error("database down"));

    expect(await service.forKind("ORDER_SHIPPED")).toEqual(DEFAULT_EMAIL_WORDING.ORDER_SHIPPED);
  });
});
