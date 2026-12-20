import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { StringValue } from "ms";
import { DEFAULT_STORE_CONTACT } from "../email/store-details";
import type { Env } from "./env.schema";

export type StorageConfig =
  | { provider: "none" }
  | {
      provider: "s3";
      bucket: string;
      region: string;
      accessKeyId: string;
      secretAccessKey: string;
      endpoint: string | undefined;
      forcePathStyle: boolean;
      publicUrl: string;
    };

export type EmailConfig =
  | { provider: "none" }
  | { provider: "log" }
  | {
      provider: "smtp";
      from: string;
      host: string;
      port: number;
      secure: boolean;
      user: string | undefined;
      pass: string | undefined;
    };

/**
 * Typed facade over @nestjs/config's ConfigService so the rest of the app
 * never reads `process.env` or an untyped string key directly.
 */
@Injectable()
export class AppConfigService {
  constructor(private readonly configService: ConfigService<Env, true>) {}

  get nodeEnv(): Env["NODE_ENV"] {
    return this.configService.get("NODE_ENV", { infer: true });
  }

  get isProduction(): boolean {
    return this.nodeEnv === "production";
  }

  get port(): number {
    return this.configService.get("PORT", { infer: true });
  }

  get databaseUrl(): string {
    return this.configService.get("DATABASE_URL", { infer: true });
  }

  get corsOrigins(): string[] {
    return this.configService
      .get("CORS_ORIGINS", { infer: true })
      .split(",")
      .map((origin) => origin.trim())
      .filter(Boolean);
  }

  get auth(): {
    accessTokenSecret: string;
    refreshTokenSecret: string;
    // Typed as `ms`'s StringValue (what @nestjs/jwt's signOptions.expiresIn
    // expects), not a plain string -- safe because env.schema.ts's regex
    // already restricts these to the exact duration shapes StringValue
    // accepts (e.g. "15m", "30d").
    accessTokenTtl: StringValue;
    refreshTokenTtl: StringValue;
  } {
    return {
      accessTokenSecret: this.configService.get("AUTH_JWT_ACCESS_SECRET", { infer: true }),
      refreshTokenSecret: this.configService.get("AUTH_JWT_REFRESH_SECRET", { infer: true }),
      accessTokenTtl: this.configService.get("AUTH_JWT_ACCESS_TTL", { infer: true }) as StringValue,
      refreshTokenTtl: this.configService.get("AUTH_JWT_REFRESH_TTL", {
        infer: true,
      }) as StringValue,
    };
  }

  /** Placeholders for future file/image storage -- unused until it's implemented. */
  /** Image upload storage. env.schema.ts guarantees every S3 field is set when it's "s3". */
  get storage(): StorageConfig {
    const get = <K extends keyof Env>(key: K): Env[K] =>
      this.configService.get(key, { infer: true });
    if (get("STORAGE_PROVIDER") !== "s3") {
      return { provider: "none" };
    }
    return {
      provider: "s3",
      bucket: get("STORAGE_BUCKET")!,
      region: get("STORAGE_REGION")!,
      accessKeyId: get("STORAGE_ACCESS_KEY_ID")!,
      secretAccessKey: get("STORAGE_SECRET_ACCESS_KEY")!,
      endpoint: get("STORAGE_ENDPOINT"),
      forcePathStyle: get("STORAGE_FORCE_PATH_STYLE"),
      publicUrl: get("STORAGE_PUBLIC_URL")!,
    };
  }

  /** Customer emails. env.schema.ts guarantees the host and sender are set for "smtp". */
  get email(): EmailConfig {
    const get = <K extends keyof Env>(key: K): Env[K] =>
      this.configService.get(key, { infer: true });
    const provider = get("EMAIL_PROVIDER");
    if (provider !== "smtp") {
      return { provider };
    }
    return {
      provider,
      from: get("EMAIL_FROM")!,
      host: get("SMTP_HOST")!,
      port: get("SMTP_PORT"),
      secure: get("SMTP_SECURE"),
      user: get("SMTP_USER"),
      pass: get("SMTP_PASS"),
    };
  }

  /** Days after delivery to ask account customers for reviews. */
  get reviewReminderDays(): number {
    return this.configService.get("REVIEW_REMINDER_DAYS", { infer: true });
  }

  /** The Admin Portal's address (no trailing slash), for links in staff emails. */
  get adminUrl(): string {
    return this.configService.get("ADMIN_URL", { infer: true });
  }

  /** Who's emailed about each new order: the configured staff, or the store's own address. */
  get orderNotificationEmails(): string[] {
    return (
      this.configService.get("ORDER_NOTIFICATION_EMAILS", { infer: true }) ?? [
        DEFAULT_STORE_CONTACT.email,
      ]
    );
  }

  /** The store's public address (no trailing slash), for links in emails. */
  get storeUrl(): string {
    return this.configService.get("STORE_URL", { infer: true });
  }
}
