import { describe, expect, it } from "vitest";
import { DEFAULT_STORE_CONTACT } from "../email/store-details";
import { DEFAULT_EMAIL_WORDING } from "../settings/email-wording";
import { reviewReminderEmail } from "./review-reminder-email";

const INPUT = {
  orderId: "01a1b2c3-0000-7000-8000-00001a2b3c4d",
  email: "ayesha@example.com",
  name: "Ayesha Khan",
  products: [
    { name: "Gold Bangle", slug: "gold-bangle" },
    { name: "Steel Shower Set", slug: "steel-shower-set" },
  ],
  storeUrl: "https://kiranabar.pk",
  contact: DEFAULT_STORE_CONTACT,
  wording: DEFAULT_EMAIL_WORDING.REVIEW_REMINDER,
};

describe("reviewReminderEmail", () => {
  it("goes to the customer, asking about their order", () => {
    const email = reviewReminderEmail(INPUT);

    expect(email.to).toBe("ayesha@example.com");
    expect(email.subject).toBe("How's your order #1A2B3C4D? Tell other shoppers");
  });

  it("asks for a review of each item, linking straight to its review form", () => {
    const { html, text } = reviewReminderEmail(INPUT);

    expect(html).toContain("Hi Ayesha Khan, we hope you're enjoying your order.");
    expect(html).toContain('href="https://kiranabar.pk/products/gold-bangle#reviews"');
    expect(html).toContain('href="https://kiranabar.pk/products/steel-shower-set#reviews"');
    expect(html).toContain("Gold Bangle");
    for (const line of [
      "Gold Bangle: https://kiranabar.pk/products/gold-bangle#reviews",
      "Steel Shower Set: https://kiranabar.pk/products/steel-shower-set#reviews",
    ]) {
      expect(text).toContain(line);
    }
  });

  it("says it only takes a minute, and how to get help instead", () => {
    const { html, text } = reviewReminderEmail(INPUT);

    expect(text).toContain("It only takes a minute");
    expect(html).toContain('href="https://wa.me/923344695252"');
  });

  it("escapes what the customer and staff typed", () => {
    const { html } = reviewReminderEmail({
      ...INPUT,
      name: "<b>Ayesha</b>",
      products: [{ name: "Pots & <Pans>", slug: "pots" }],
    });

    expect(html).not.toContain("<b>Ayesha</b>");
    expect(html).toContain("Pots &amp; &lt;Pans&gt;");
  });

  it("uses the staff's wording, filling in the order number and name, escaped", () => {
    const email = reviewReminderEmail({
      ...INPUT,
      name: "<b>Ayesha</b>",
      wording: {
        subject: "Rate your order {order}",
        heading: "Tell us, {name}",
        message: "Your opinion helps.\n\nThank you!",
      },
    });

    expect(email.subject).toBe("Rate your order #1A2B3C4D");
    expect(email.html).toContain("Tell us, &lt;b&gt;Ayesha&lt;/b&gt;");
    expect(email.html).toContain("Your opinion helps.");
    expect(email.html).toContain("Thank you!");
    // The review links are still added automatically.
    expect(email.html).toContain("/products/gold-bangle#reviews");
  });

  it("is labelled for the email log: a review reminder, for this order", () => {
    expect(reviewReminderEmail(INPUT)).toMatchObject({
      kind: "REVIEW_REMINDER",
      orderId: INPUT.orderId,
    });
  });

  it("gives the store's saved WhatsApp number and email", () => {
    const { html, text } = reviewReminderEmail({
      ...INPUT,
      contact: {
        phone: "+923001112222",
        whatsapp: "+923009998888",
        email: "hello@kiranabar.pk",
        location: "Lahore, Pakistan",
        hours: "Every day",
      },
    });

    for (const body of [html, text]) {
      expect(body).toContain("wa.me/923009998888");
      expect(body).toContain("hello@kiranabar.pk");
    }
    expect(html).not.toContain("kiranabarofficial@gmail.com");
  });

  it("opens with the store's logo, linked to the store", () => {
    const { html } = reviewReminderEmail(INPUT);

    // The logo (2x image shown at half size), linking home; its alt text is the
    // name, for mail apps that hide images. It replaces the old text header.
    expect(html).toMatch(
      /<a href="https:\/\/kiranabar\.pk\/"[^>]*><img src="https:\/\/kiranabar\.pk\/email-logo\.png" width="110" height="14" alt="Kiranabar"/,
    );
    expect(html).not.toContain(">Kiranabar</p>");
  });
});
