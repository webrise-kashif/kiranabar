import { ConfigService } from "@nestjs/config";
import { describe, expect, it } from "vitest";
import { AppConfigService } from "./app-config.service";
import type { Env } from "./env.schema";

function buildService(overrides: Partial<Env> = {}): AppConfigService {
  const env: Env = {
    NODE_ENV: "development",
    PORT: 3000,
    DATABASE_URL: "postgresql://localhost:5432/db",
    CORS_ORIGINS: "",
    AUTH_JWT_ACCESS_SECRET: "a".repeat(32),
    AUTH_JWT_REFRESH_SECRET: "b".repeat(32),
    AUTH_JWT_ACCESS_TTL: "15m",
    AUTH_JWT_REFRESH_TTL: "30d",
    STORAGE_PROVIDER: "none",
    STORAGE_FORCE_PATH_STYLE: false,
    EMAIL_PROVIDER: "none",
    SMTP_PORT: 587,
    SMTP_SECURE: false,
    STORE_URL: "http://localhost:3001",
    ADMIN_URL: "http://localhost:5173",
    REVIEW_REMINDER_DAYS: 3,
    ...overrides,
  };

  return new AppConfigService(new ConfigService(env));
}

describe("AppConfigService", () => {
  it("parses a comma-separated CORS_ORIGINS into a trimmed list", () => {
    const service = buildService({
      CORS_ORIGINS: "http://localhost:3001, http://localhost:5173",
    });

    expect(service.corsOrigins).toEqual(["http://localhost:3001", "http://localhost:5173"]);
  });

  it("returns an empty array when CORS_ORIGINS is unset", () => {
    expect(buildService({ CORS_ORIGINS: "" }).corsOrigins).toEqual([]);
  });

  it("derives isProduction from NODE_ENV", () => {
    expect(buildService({ NODE_ENV: "production" }).isProduction).toBe(true);
    expect(buildService({ NODE_ENV: "development" }).isProduction).toBe(false);
  });

  it("exposes the database URL and port as typed values", () => {
    const service = buildService({
      DATABASE_URL: "postgresql://user:pass@db:5432/ecommerce",
      PORT: 4000,
    });

    expect(service.databaseUrl).toBe("postgresql://user:pass@db:5432/ecommerce");
    expect(service.port).toBe(4000);
  });

  it("exposes auth configuration", () => {
    const service = buildService();

    expect(service.auth.accessTokenSecret).toBe("a".repeat(32));
    expect(service.auth.accessTokenTtl).toBe("15m");
  });

  it("reports storage as switched off by default", () => {
    expect(buildService().storage).toEqual({ provider: "none" });
  });

  it("exposes a complete S3 storage configuration", () => {
    const service = buildService({
      STORAGE_PROVIDER: "s3",
      STORAGE_BUCKET: "kiranabar-images",
      STORAGE_REGION: "us-east-1",
      STORAGE_ACCESS_KEY_ID: "key",
      STORAGE_SECRET_ACCESS_KEY: "secret",
      STORAGE_ENDPOINT: "http://localhost:7070",
      STORAGE_FORCE_PATH_STYLE: true,
      STORAGE_PUBLIC_URL: "http://localhost:7070/kiranabar-images",
    });

    expect(service.storage).toEqual({
      provider: "s3",
      bucket: "kiranabar-images",
      region: "us-east-1",
      accessKeyId: "key",
      secretAccessKey: "secret",
      endpoint: "http://localhost:7070",
      forcePathStyle: true,
      publicUrl: "http://localhost:7070/kiranabar-images",
    });
  });

  it("reports email as switched off by default, with the store's address for links", () => {
    const service = buildService();

    expect(service.email).toEqual({ provider: "none" });
    expect(service.storeUrl).toBe("http://localhost:3001");
  });

  it("sends new-order emails to the store's address unless staff addresses are set", () => {
    expect(buildService().orderNotificationEmails).toEqual(["kiranabarofficial@gmail.com"]);
    expect(
      buildService({ ORDER_NOTIFICATION_EMAILS: ["orders@kiranabar.pk"] }).orderNotificationEmails,
    ).toEqual(["orders@kiranabar.pk"]);
    expect(buildService().adminUrl).toBe("http://localhost:5173");
  });

  it("exposes how many days after delivery to ask for reviews", () => {
    expect(buildService({ REVIEW_REMINDER_DAYS: 5 }).reviewReminderDays).toBe(5);
  });

  it("exposes log-to-files email, and a complete SMTP configuration", () => {
    expect(buildService({ EMAIL_PROVIDER: "log" }).email).toEqual({ provider: "log" });

    const smtp = buildService({
      EMAIL_PROVIDER: "smtp",
      EMAIL_FROM: "Kiranabar <kiranabarofficial@gmail.com>",
      SMTP_HOST: "smtp.gmail.com",
      SMTP_PORT: 465,
      SMTP_SECURE: true,
      SMTP_USER: "kiranabarofficial@gmail.com",
      SMTP_PASS: "app-password",
    });

    expect(smtp.email).toEqual({
      provider: "smtp",
      from: "Kiranabar <kiranabarofficial@gmail.com>",
      host: "smtp.gmail.com",
      port: 465,
      secure: true,
      user: "kiranabarofficial@gmail.com",
      pass: "app-password",
    });
  });
});
