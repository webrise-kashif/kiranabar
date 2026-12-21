import { describe, expect, it } from "vitest";
import { DEFAULT_STORE_CONTACT } from "../email/store-details";
import { passwordResetEmail } from "./password-reset-email";

const INPUT = {
  to: "ayesha@example.com",
  resetUrl: "https://kiranabar.pk/reset-password?token=abc123",
  storeUrl: "https://kiranabar.pk",
  contact: DEFAULT_STORE_CONTACT,
};

describe("passwordResetEmail", () => {
  it("goes to the account's email, about resetting the password", () => {
    const email = passwordResetEmail(INPUT);

    expect(email.to).toBe("ayesha@example.com");
    expect(email.subject).toBe("Reset your Kiranabar password");
  });

  it("links to the page for choosing a new password, in both versions", () => {
    const { html, text } = passwordResetEmail(INPUT);

    expect(html).toContain('href="https://kiranabar.pk/reset-password?token=abc123"');
    expect(text).toContain("https://kiranabar.pk/reset-password?token=abc123");
  });

  it("says the link lasts an hour and works once, and what to do if it wasn't them", () => {
    const { html, text } = passwordResetEmail(INPUT);

    for (const body of [html, text]) {
      expect(body).toContain("works once, for 1 hour");
      expect(body).toContain("If you didn't ask for this, you can ignore this email");
    }
  });

  it("gives the store's saved contact details", () => {
    const { html, text } = passwordResetEmail({
      ...INPUT,
      contact: { ...DEFAULT_STORE_CONTACT, whatsapp: "+923009998888", email: "hi@kiranabar.pk" },
    });

    for (const body of [html, text]) {
      expect(body).toContain("wa.me/923009998888");
      expect(body).toContain("hi@kiranabar.pk");
    }
  });

  it("opens with the store's logo", () => {
    expect(passwordResetEmail(INPUT).html).toContain('src="https://kiranabar.pk/email-logo.png"');
  });

  it("escapes the link", () => {
    const { html } = passwordResetEmail({
      ...INPUT,
      resetUrl: 'https://kiranabar.pk/reset-password?token="><b>x',
    });

    expect(html).not.toContain('"><b>x');
  });

  it("is labelled for the email log as a password reset, about no order", () => {
    const email = passwordResetEmail(INPUT);

    expect(email.kind).toBe("PASSWORD_RESET");
    expect(email.orderId).toBeUndefined();
  });
});
