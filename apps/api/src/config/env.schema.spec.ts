import { describe, expect, it } from "vitest";
import { validateEnv } from "./env.schema";

describe("validateEnv", () => {
  const baseEnv = {
    DATABASE_URL: "postgresql://user:pass@localhost:5432/db",
    AUTH_JWT_ACCESS_SECRET: "a".repeat(32),
    AUTH_JWT_REFRESH_SECRET: "b".repeat(32),
  };

  it("applies defaults for a minimal valid environment", () => {
    const result = validateEnv(baseEnv);

    expect(result.NODE_ENV).toBe("development");
    expect(result.PORT).toBe(3000);
    expect(result.CORS_ORIGINS).toBe("");
    expect(result.STORAGE_PROVIDER).toBe("none");
    expect(result.AUTH_JWT_ACCESS_TTL).toBe("15m");
  });

  it("coerces PORT from a string", () => {
    const result = validateEnv({ ...baseEnv, PORT: "4000" });

    expect(result.PORT).toBe(4000);
  });

  it("throws when DATABASE_URL is missing", () => {
    expect(() => validateEnv({ ...baseEnv, DATABASE_URL: undefined })).toThrow(/DATABASE_URL/);
  });

  it("throws when an auth secret is missing or too short", () => {
    expect(() => validateEnv({ ...baseEnv, AUTH_JWT_ACCESS_SECRET: undefined })).toThrow(
      /AUTH_JWT_ACCESS_SECRET/,
    );
    expect(() => validateEnv({ ...baseEnv, AUTH_JWT_REFRESH_SECRET: "too-short" })).toThrow(
      /AUTH_JWT_REFRESH_SECRET/,
    );
  });

  it("throws on an invalid NODE_ENV", () => {
    expect(() => validateEnv({ ...baseEnv, NODE_ENV: "staging" })).toThrow();
  });

  it("throws on an invalid STORAGE_PROVIDER", () => {
    expect(() => validateEnv({ ...baseEnv, STORAGE_PROVIDER: "gcs" })).toThrow();
  });

  describe("S3 storage", () => {
    const s3Env = {
      ...baseEnv,
      STORAGE_PROVIDER: "s3",
      STORAGE_BUCKET: "kiranabar-images",
      STORAGE_REGION: "us-east-1",
      STORAGE_ACCESS_KEY_ID: "key",
      STORAGE_SECRET_ACCESS_KEY: "secret",
      STORAGE_PUBLIC_URL: "https://images.example.com",
    };

    it("accepts a complete configuration, with an optional endpoint and path-style addressing", () => {
      const result = validateEnv({
        ...s3Env,
        STORAGE_ENDPOINT: "http://localhost:7070",
        STORAGE_FORCE_PATH_STYLE: "true",
      });

      expect(result).toMatchObject({
        STORAGE_PROVIDER: "s3",
        STORAGE_BUCKET: "kiranabar-images",
        STORAGE_ENDPOINT: "http://localhost:7070",
        STORAGE_FORCE_PATH_STYLE: true,
      });
    });

    it("defaults to virtual-hosted addressing (AWS S3)", () => {
      expect(validateEnv(s3Env).STORAGE_FORCE_PATH_STYLE).toBe(false);
    });

    it("throws at startup, naming each missing setting, when S3 is chosen but incomplete", () => {
      const { STORAGE_BUCKET: _bucket, STORAGE_PUBLIC_URL: _publicUrl, ...incomplete } = s3Env;

      expect(() => validateEnv(incomplete)).toThrow(/STORAGE_BUCKET[\s\S]*STORAGE_PUBLIC_URL/);
    });

    it("rejects a public URL that isn't http(s)", () => {
      expect(() => validateEnv({ ...s3Env, STORAGE_PUBLIC_URL: "images.example.com" })).toThrow(
        /STORAGE_PUBLIC_URL/,
      );
    });
  });

  describe("email", () => {
    it("sends nothing by default, and links emails to the local store", () => {
      const result = validateEnv(baseEnv);

      expect(result.EMAIL_PROVIDER).toBe("none");
      expect(result.STORE_URL).toBe("http://localhost:3001");
    });

    it("accepts an SMTP server, with port 587 and STARTTLS by default", () => {
      const result = validateEnv({
        ...baseEnv,
        EMAIL_PROVIDER: "smtp",
        EMAIL_FROM: "Kiranabar <kiranabarofficial@gmail.com>",
        SMTP_HOST: "smtp.gmail.com",
        SMTP_USER: "kiranabarofficial@gmail.com",
        SMTP_PASS: "app-password",
        STORE_URL: "https://kiranabar.pk/",
      });

      expect(result).toMatchObject({
        EMAIL_PROVIDER: "smtp",
        SMTP_PORT: 587,
        SMTP_SECURE: false,
        STORE_URL: "https://kiranabar.pk",
      });
    });

    it("throws at startup, naming what's missing, when SMTP is chosen but incomplete", () => {
      expect(() => validateEnv({ ...baseEnv, EMAIL_PROVIDER: "smtp" })).toThrow(
        /SMTP_HOST is required when EMAIL_PROVIDER=smtp[\s\S]*EMAIL_FROM is required when EMAIL_PROVIDER=smtp/,
      );
    });

    it("sends new-order emails to the store by default, or to a list of staff", () => {
      expect(validateEnv(baseEnv).ORDER_NOTIFICATION_EMAILS).toBeUndefined();
      expect(validateEnv(baseEnv).ADMIN_URL).toBe("http://localhost:5173");

      const result = validateEnv({
        ...baseEnv,
        ORDER_NOTIFICATION_EMAILS: " orders@kiranabar.pk, owner@example.com ",
        ADMIN_URL: "https://admin.kiranabar.pk/",
      });

      expect(result.ORDER_NOTIFICATION_EMAILS).toEqual([
        "orders@kiranabar.pk",
        "owner@example.com",
      ]);
      expect(result.ADMIN_URL).toBe("https://admin.kiranabar.pk");
    });

    it("rejects a staff address that isn't an email", () => {
      expect(() =>
        validateEnv({ ...baseEnv, ORDER_NOTIFICATION_EMAILS: "orders@kiranabar.pk, nope" }),
      ).toThrow(/ORDER_NOTIFICATION_EMAILS/);
    });

    it("sends review reminders 3 days after delivery unless told otherwise", () => {
      expect(validateEnv(baseEnv).REVIEW_REMINDER_DAYS).toBe(3);
      expect(validateEnv({ ...baseEnv, REVIEW_REMINDER_DAYS: "5" }).REVIEW_REMINDER_DAYS).toBe(5);
      expect(() => validateEnv({ ...baseEnv, REVIEW_REMINDER_DAYS: "0" })).toThrow();
    });

    it("rejects an unknown provider", () => {
      expect(() => validateEnv({ ...baseEnv, EMAIL_PROVIDER: "carrier-pigeon" })).toThrow();
    });
  });
});
