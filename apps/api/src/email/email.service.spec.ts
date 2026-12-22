import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AppConfigService, EmailConfig } from "../config/app-config.service";
import type { EmailLogService } from "./email-log.service";
import { EmailService } from "./email.service";

const { sendMail, createTransport } = vi.hoisted(() => {
  const sendMail = vi.fn().mockResolvedValue({});
  return { sendMail, createTransport: vi.fn(() => ({ sendMail })) };
});
vi.mock("nodemailer", () => ({ default: { createTransport }, createTransport }));

const MESSAGE = {
  to: "ayesha@gmail.com",
  subject: "We've received your order #1A2B3C4D",
  html: "<p>Thank you</p>",
  text: "Thank you",
};

/** Records each attempt for the admin's email log. */
const emailLog = { record: vi.fn() };

function service(email: EmailConfig, logDir?: string) {
  return new EmailService(
    { email } as AppConfigService,
    emailLog as unknown as EmailLogService,
    logDir,
  );
}

const SMTP: EmailConfig = {
  provider: "smtp",
  from: "shop@example.com",
  host: "smtp.example.com",
  port: 587,
  secure: false,
  user: "u",
  pass: "p",
};

describe("EmailService", () => {
  let dir: string;

  beforeEach(() => {
    vi.clearAllMocks();
    emailLog.record.mockResolvedValue(undefined);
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
    expect(files[0]).toMatch(/^\d{8}-\d{6}-\d{3}-ayesha-gmail-com\.html$/);
    const saved = readFileSync(join(dir, files[0]!), "utf8");
    expect(saved).toContain("To: ayesha@gmail.com");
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
    }).send({ ...MESSAGE, replyTo: "customer@gmail.com" });

    expect(sendMail).toHaveBeenCalledWith(
      expect.objectContaining({ replyTo: "customer@gmail.com" }),
    );
  });

  describe("made-up test addresses (example.com, .test, ...)", () => {
    // Test runs and previews use them, sometimes against a dev API that
    // has a real SMTP server: those emails are saved, never sent.
    it.each(["smoke-guest-1@example.com", "a@example.org", "b@shop.test", "c@x.invalid"])(
      "saves an email to %s to a file instead of sending it",
      async (to) => {
        await service(SMTP, dir).send({ ...MESSAGE, to, kind: "ORDER_PLACED" });

        expect(sendMail).not.toHaveBeenCalled();
        expect(readdirSync(dir)).toHaveLength(1);
        expect(emailLog.record).toHaveBeenCalledWith(expect.objectContaining({ to }), "SAVED");
      },
    );

    it("saves the store's email about a test shopper's order (Reply-To) too", async () => {
      await service(SMTP, dir).send({
        ...MESSAGE,
        to: "kiranabarofficial@gmail.com",
        replyTo: "smoke-guest-1@example.com",
      });

      expect(sendMail).not.toHaveBeenCalled();
      expect(readdirSync(dir)).toHaveLength(1);
    });

    it("still sends to a real address that merely looks similar", async () => {
      await service(SMTP, dir).send({ ...MESSAGE, to: "ali@example.com.pk" });

      expect(sendMail).toHaveBeenCalled();
    });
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

  describe("the email log", () => {
    const TAGGED = { ...MESSAGE, kind: "ORDER_PLACED", orderId: "order-1" };

    it("records an email that went out", async () => {
      await service(SMTP).send(TAGGED);

      expect(emailLog.record).toHaveBeenCalledWith(TAGGED, "SENT");
    });

    it("never hands the log's labels to the mail server", async () => {
      await service(SMTP).send(TAGGED);

      const [mail] = sendMail.mock.calls[0]! as [Record<string, unknown>];
      expect(mail).not.toHaveProperty("kind");
      expect(mail).not.toHaveProperty("orderId");
    });

    it("records a failure with its reason, and still lets it reach the caller", async () => {
      sendMail.mockRejectedValueOnce(new Error("Invalid login"));

      await expect(service(SMTP).send(TAGGED)).rejects.toThrow("Invalid login");
      expect(emailLog.record).toHaveBeenCalledWith(TAGGED, "FAILED", "Invalid login");
    });

    it("records what wasn't sent because email is switched off", async () => {
      await service({ provider: "none" }).send(TAGGED);

      expect(emailLog.record).toHaveBeenCalledWith(TAGGED, "NOT_SENT");
    });

    it("records an email saved to a file in development as saved, not sent", async () => {
      await service({ provider: "log" }, dir).send(TAGGED);

      expect(emailLog.record).toHaveBeenCalledWith(TAGGED, "SAVED");
    });

    it("still sends when the log can't be written", async () => {
      emailLog.record.mockRejectedValue(new Error("database down"));

      await expect(service(SMTP).send(TAGGED)).resolves.toBeUndefined();
      expect(sendMail).toHaveBeenCalled();
    });
  });
});
