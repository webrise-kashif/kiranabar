import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AppConfigService, EmailConfig } from "../config/app-config.service";
import { EmailService } from "./email.service";

const { sendMail, createTransport } = vi.hoisted(() => {
  const sendMail = vi.fn().mockResolvedValue({});
  return { sendMail, createTransport: vi.fn(() => ({ sendMail })) };
});
vi.mock("nodemailer", () => ({ default: { createTransport }, createTransport }));

const MESSAGE = {
  to: "ayesha@example.com",
  subject: "We've received your order #1A2B3C4D",
  html: "<p>Thank you</p>",
  text: "Thank you",
};

function service(email: EmailConfig, logDir?: string) {
  return new EmailService({ email } as AppConfigService, logDir);
}

describe("EmailService", () => {
  let dir: string;

  beforeEach(() => {
    vi.clearAllMocks();
    dir = mkdtempSync(join(tmpdir(), "kiranabar-mail-"));
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it("sends nothing when email is switched off", async () => {
    await service({ provider: "none" }, dir).send(MESSAGE);

    expect(createTransport).not.toHaveBeenCalled();
    expect(readdirSync(dir)).toEqual([]);
  });

  it("saves each email as an HTML file to open in a browser, in log mode", async () => {
    await service({ provider: "log" }, dir).send(MESSAGE);

    const files = readdirSync(dir);
    expect(files).toHaveLength(1);
    expect(files[0]).toMatch(/^\d{8}-\d{6}-\d{3}-ayesha-example-com\.html$/);
    const saved = readFileSync(join(dir, files[0]!), "utf8");
    expect(saved).toContain("To: ayesha@example.com");
    expect(saved).toContain("Subject: We've received your order #1A2B3C4D");
    expect(saved).toContain("<p>Thank you</p>");
    expect(createTransport).not.toHaveBeenCalled();
  });

  it("sends through the SMTP server, from the store's address", async () => {
    const smtp = service({
      provider: "smtp",
      from: "Kiranabar <kiranabarofficial@gmail.com>",
      host: "smtp.gmail.com",
      port: 587,
      secure: false,
      user: "kiranabarofficial@gmail.com",
      pass: "app-password",
    });

    await smtp.send(MESSAGE);
    await smtp.send(MESSAGE);

    // One connection setup, reused.
    expect(createTransport).toHaveBeenCalledTimes(1);
    expect(createTransport).toHaveBeenCalledWith({
      host: "smtp.gmail.com",
      port: 587,
      secure: false,
      auth: { user: "kiranabarofficial@gmail.com", pass: "app-password" },
    });
    expect(sendMail).toHaveBeenCalledWith({
      from: "Kiranabar <kiranabarofficial@gmail.com>",
      ...MESSAGE,
    });
  });

  it("passes on a Reply-To, so a reply goes to the customer", async () => {
    await service({
      provider: "smtp",
      from: "shop@example.com",
      host: "smtp.example.com",
      port: 587,
      secure: false,
      user: "u",
      pass: "p",
    }).send({ ...MESSAGE, replyTo: "customer@example.com" });

    expect(sendMail).toHaveBeenCalledWith(
      expect.objectContaining({ replyTo: "customer@example.com" }),
    );
  });

  it("connects without a login when the server needs none", async () => {
    await service({
      provider: "smtp",
      from: "shop@example.com",
      host: "relay.local",
      port: 25,
      secure: false,
      user: undefined,
      pass: undefined,
    }).send(MESSAGE);

    expect(createTransport).toHaveBeenCalledWith({
      host: "relay.local",
      port: 25,
      secure: false,
    });
  });

  it("lets a sending failure reach the caller", async () => {
    sendMail.mockRejectedValueOnce(new Error("Invalid login"));

    await expect(
      service({
        provider: "smtp",
        from: "shop@example.com",
        host: "smtp.example.com",
        port: 587,
        secure: false,
        user: "u",
        pass: "p",
      }).send(MESSAGE),
    ).rejects.toThrow("Invalid login");
  });
});
