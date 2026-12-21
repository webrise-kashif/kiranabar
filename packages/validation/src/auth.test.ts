import { describe, expect, it } from "vitest";
import {
  changeUserRoleSchema,
  forgotPasswordSchema,
  listUsersQuerySchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
} from "./auth";

describe("registerSchema", () => {
  it("accepts a valid email/password and lowercases/trims the email", () => {
    const result = registerSchema.parse({ email: "  User@Example.com ", password: "correcthorse" });

    expect(result.email).toBe("user@example.com");
  });

  it("rejects an invalid email", () => {
    expect(() =>
      registerSchema.parse({ email: "not-an-email", password: "correcthorse" }),
    ).toThrow();
  });

  it("rejects a password shorter than 8 characters", () => {
    expect(() => registerSchema.parse({ email: "user@example.com", password: "short1" })).toThrow();
  });

  it("rejects a password longer than 128 characters", () => {
    expect(() =>
      registerSchema.parse({ email: "user@example.com", password: "a".repeat(129) }),
    ).toThrow();
  });
});

describe("loginSchema", () => {
  it("only requires presence of a password, not its strength", () => {
    const result = loginSchema.parse({ email: "user@example.com", password: "x" });

    expect(result.password).toBe("x");
  });

  it("rejects an empty password", () => {
    expect(() => loginSchema.parse({ email: "user@example.com", password: "" })).toThrow();
  });
});

describe("changeUserRoleSchema", () => {
  it("accepts a known role", () => {
    expect(changeUserRoleSchema.parse({ role: "ADMIN" })).toEqual({ role: "ADMIN" });
  });

  it("rejects an unknown role", () => {
    expect(() => changeUserRoleSchema.parse({ role: "OWNER" })).toThrow();
  });
});

describe("listUsersQuerySchema", () => {
  it("pages through accounts, optionally searched and narrowed to a role", () => {
    expect(listUsersQuerySchema.parse({ search: "  ayesha ", role: "ADMIN" })).toEqual({
      page: 1,
      pageSize: 20,
      search: "ayesha",
      role: "ADMIN",
    });
    expect(listUsersQuerySchema.parse({})).toEqual({ page: 1, pageSize: 20 });
  });

  it("treats a blank search as no search", () => {
    expect(listUsersQuerySchema.parse({ search: "   " }).search).toBeUndefined();
  });

  it("rejects an unknown role and an over-long search", () => {
    expect(listUsersQuerySchema.safeParse({ role: "OWNER" }).success).toBe(false);
    expect(listUsersQuerySchema.safeParse({ search: "x".repeat(201) }).success).toBe(false);
  });
});

describe("forgotPasswordSchema", () => {
  it("accepts an email, trimmed and lowercased", () => {
    expect(forgotPasswordSchema.parse({ email: " Ayesha@Example.com " })).toEqual({
      email: "ayesha@example.com",
    });
  });

  it("rejects something that isn't an email", () => {
    expect(forgotPasswordSchema.safeParse({ email: "ayesha" }).success).toBe(false);
  });
});

describe("resetPasswordSchema", () => {
  it("accepts the link's token and a new password", () => {
    expect(resetPasswordSchema.parse({ token: "abc123", password: "correcthorse" })).toEqual({
      token: "abc123",
      password: "correcthorse",
    });
  });

  it("holds the new password to the same rules as registering", () => {
    const result = resetPasswordSchema.safeParse({ token: "abc123", password: "short" });

    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe("Password must be at least 8 characters");
  });

  it("rejects a missing or oversized token", () => {
    expect(resetPasswordSchema.safeParse({ token: "", password: "correcthorse" }).success).toBe(
      false,
    );
    expect(
      resetPasswordSchema.safeParse({ token: "a".repeat(201), password: "correcthorse" }).success,
    ).toBe(false);
  });
});
