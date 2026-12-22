import { mkdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { Inject, Injectable, Logger, Optional } from "@nestjs/common";
import nodemailer, { type Transporter } from "nodemailer";
import { AppConfigService } from "../config/app-config.service";
import { EmailLogService, type EmailStatus } from "./email-log.service";
import { escapeHtml } from "./escape-html";

export interface EmailMessage {
  to: string;
  subject: string;
  html: string;
  /** The plain-text version, for mail apps that don't show HTML. */
  text: string;
  /** Where a reply goes, when not back to the sender (e.g. the customer, for staff emails). */
  replyTo?: string;
  /** For the admin's email log only (never sent): what kind of email this is. */
  kind?: string;
  /** For the admin's email log only (never sent): the order it's about. */
  orderId?: string;
}

/**
 * Addresses that can't belong to anyone (RFC 2606): the made-up ones test
 * runs and previews use, e.g. smoke-guest-1@example.com.
 */
const TEST_ADDRESS =
  /@(?:[^@]+\.)?(?:example\.(?:com|net|org)|[^@.]+\.(?:test|example|invalid|localhost))$/i;

/** A test address as the recipient, or as the shopper a store email is about. */
function isForTestAddress(message: EmailMessage): boolean {
  return [message.to, message.replyTo].some((address) => address && TEST_ADDRESS.test(address));
}

/** Where "log" mode saves emails; overridable for tests. */
export const EMAIL_LOG_DIR = Symbol("EMAIL_LOG_DIR");

/**
 * Sends customer emails through whichever provider is configured
 * (EMAIL_PROVIDER): an SMTP server in production, HTML files to open in a
 * browser in development, or nothing at all. Callers decide what a failure
 * means -- this lets it through.
 */
@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);
  private transporter: Transporter | undefined;

  constructor(
    private readonly config: AppConfigService,
    private readonly emailLog: EmailLogService,
    @Optional() @Inject(EMAIL_LOG_DIR) private readonly logDir: string = ".mail",
  ) {}

  /**
   * Sends one email, and records the attempt in the admin's email log --
   * sent, failed (with why) or not sent (email switched off). A failure
   * still reaches the caller; a log that can't be written never stops an
   * email.
   */
  async send(message: EmailMessage): Promise<void> {
    if (this.config.email.provider === "none") {
      await this.record(message, "NOT_SENT");
      return;
    }
    try {
      await this.deliver(message);
    } catch (error) {
      await this.record(message, "FAILED", error instanceof Error ? error.message : String(error));
      throw error;
    }
    await this.record(message, this.savesToFile(message) ? "SAVED" : "SENT");
  }

  /**
   * In development ("log") every email is only written to a file -- and so
   * is any email for a made-up test address, even with a real SMTP server
   * (a test run against a dev API that sends real email).
   */
  private savesToFile(message: EmailMessage): boolean {
    return this.config.email.provider === "log" || isForTestAddress(message);
  }

  private async deliver(message: EmailMessage): Promise<void> {
    const email = this.config.email;
    // The log's labels stay here: they're not part of the email.
    const { kind: _kind, orderId: _orderId, ...mail } = message;
    // send() never gets here with "none".
    if (email.provider !== "smtp" || this.savesToFile(message)) {
      return this.saveToFile(mail);
    }
    // One connection setup for the life of the app.
    this.transporter ??= nodemailer.createTransport({
      host: email.host,
      port: email.port,
      secure: email.secure,
      ...(email.user ? { auth: { user: email.user, pass: email.pass } } : {}),
    });
    await this.transporter.sendMail({ from: email.from, ...mail });
  }

  private async record(message: EmailMessage, status: EmailStatus, error?: string) {
    try {
      await (error === undefined
        ? this.emailLog.record(message, status)
        : this.emailLog.record(message, status, error));
    } catch (failure) {
      this.logger.warn(`Couldn't record the email to ${message.to}: ${String(failure)}`);
    }
  }

  private async saveToFile(message: EmailMessage): Promise<void> {
    const stamp = new Date().toISOString().replace(/[-:]/g, "").replace("T", "-").replace(".", "-");
    const name = `${stamp.slice(0, 19)}-${message.to.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}.html`;
    await mkdir(this.logDir, { recursive: true });
    const path = join(this.logDir, name);
    await writeFile(
      path,
      `<!-- To: ${escapeHtml(message.to)} -->\n<p style="font:13px monospace;color:#666">To: ${escapeHtml(message.to)}<br>Subject: ${escapeHtml(message.subject)}</p>\n${message.html}\n`,
    );
    this.logger.log(`Email to ${message.to} saved: ${resolve(path)}`);
  }
}
