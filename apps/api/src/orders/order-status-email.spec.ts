import type { Order, OrderStatus } from "@kiranabar/types";
import { describe, expect, it } from "vitest";
import { DEFAULT_EMAIL_WORDING } from "../settings/email-wording";
import { DEFAULT_STORE_CONTACT } from "../email/store-details";
import { orderStatusEmail, statusEmailKind } from "./order-status-email";

const OTHER_CONTACT = {
  phone: "+923001112222",
  whatsapp: "+923009998888",
  email: "hello@kiranabar.pk",
  location: "Lahore, Pakistan",
  hours: "Every day, 9:00 AM – 9:00 PM",
};

const ORDER: Order = {
  id: "01a1b2c3-0000-7000-8000-00001a2b3c4d",
  status: "CONFIRMED",
  autoConfirmed: false,
  paymentMethod: "CASH_ON_DELIVERY",
  paymentStatus: "UNPAID",
  items: [
    {
      id: "item-1",
      productId: "p1",
      productName: "Gold Bangle",
      productSku: "BANGLE-1",
      variantId: null,
      variantSku: null,
      variantAttributes: null,
      unitPrice: "1200.00",
      quantity: 2,
      lineTotal: "2400.00",
      returnedQuantity: 0,
    },
  ],
  subtotal: "2400.00",
  shippingFee: "300.00",
  total: "2700.00",
  currency: "PKR",
  refundedTotal: "0.00",
  refunds: [],
  email: "ayesha@example.com",
  isGuest: false,
  shippingAddress: {
    recipientName: "Ayesha Khan",
    line1: "House 12",
    line2: null,
    city: "Lahore",
    state: "Punjab",
    postalCode: null,
    country: "PK",
    phone: "+923001234567",
  },
  billingAddress: null,
  createdAt: "2026-12-16T10:00:00.000Z",
  updatedAt: "2026-12-16T10:00:00.000Z",
};

const STORE = "https://kiranabar.pk";
// Today's wording for that status (or any, for statuses that send nothing).
const at = (status: OrderStatus, overrides: Partial<Order> = {}) =>
  orderStatusEmail(
    { ...ORDER, status, ...overrides },
    {
      storeUrl: STORE,
      contact: DEFAULT_STORE_CONTACT,
      wording: DEFAULT_EMAIL_WORDING[statusEmailKind(status) ?? "ORDER_CONFIRMED"],
    },
  );

describe("orderStatusEmail", () => {
  it("tells the customer their order is confirmed and on the way soon", () => {
    const email = at("CONFIRMED")!;

    expect(email.to).toBe("ayesha@example.com");
    expect(email.subject).toBe("Your order #1A2B3C4D is confirmed");
    for (const body of [email.html, email.text]) {
      expect(body).toContain("Your order is confirmed, Ayesha Khan");
      expect(body).toContain("3–5 working days");
      expect(body).toContain("please have Rs 2,700 ready");
    }
  });

  it("tells them it's on its way, and to keep their phone on", () => {
    const email = at("SHIPPED")!;

    expect(email.subject).toBe("Your order #1A2B3C4D is on its way");
    expect(email.text).toContain("Your order is on its way");
    expect(email.text).toContain("keep your phone on — the courier may call");
    expect(email.text).toContain("please have Rs 2,700 ready");
  });

  it("thanks them once it's delivered, inviting a review and pointing to returns", () => {
    const email = at("DELIVERED", { paymentStatus: "PAID" })!;

    expect(email.subject).toBe("Your order #1A2B3C4D has been delivered");
    expect(email.text).toContain("We hope you love it");
    expect(email.text).not.toContain("ready");
    expect(email.html).toContain(`href="${STORE}/products/p1#reviews"`);
    expect(email.html).toContain(`href="${STORE}/policies/returns"`);
  });

  it("doesn't invite a guest to review -- reviews need an account", () => {
    const email = at("DELIVERED", { isGuest: true, paymentStatus: "PAID" })!;

    expect(email.html).not.toContain("#reviews");
  });

  it("says when it's been cancelled, and how to get in touch", () => {
    const email = at("CANCELLED")!;

    expect(email.subject).toBe("Your order #1A2B3C4D has been cancelled");
    expect(email.text).toContain("Your order has been cancelled");
    expect(email.text).toContain("If you didn't expect this");
    expect(email.text).not.toContain("ready");
    expect(email.html).toContain('href="https://wa.me/923344695252"');
  });

  it("lists the items and the total", () => {
    const { html, text } = at("SHIPPED")!;

    for (const body of [html, text]) {
      expect(body).toContain("Gold Bangle × 2");
      expect(body).toContain("Rs 2,700");
    }
  });

  it("links an account's order page, and a guest to tracking (their private link can't be resent)", () => {
    expect(at("SHIPPED")!.html).toContain(`href="${STORE}/orders/${ORDER.id}"`);

    const guest = at("SHIPPED", { isGuest: true })!;
    expect(guest.html).toContain(`href="${STORE}/track-order?order=%231A2B3C4D"`);
    expect(guest.html).not.toContain(`/orders/${ORDER.id}`);
  });

  it.each(["PLACED", "RETURNED"] as const)("sends nothing for %s", (status) => {
    expect(at(status)).toBeNull();
  });

  it("escapes what the customer typed", () => {
    const email = at("SHIPPED", {
      shippingAddress: { ...ORDER.shippingAddress, recipientName: "<b>Ayesha</b>" },
    })!;

    expect(email.html).not.toContain("<b>Ayesha</b>");
    expect(email.html).toContain("&lt;b&gt;Ayesha&lt;/b&gt;");
  });

  it("names the email each status sends, and none for the rest", () => {
    expect(statusEmailKind("CONFIRMED")).toBe("ORDER_CONFIRMED");
    expect(statusEmailKind("SHIPPED")).toBe("ORDER_SHIPPED");
    expect(statusEmailKind("DELIVERED")).toBe("ORDER_DELIVERED");
    expect(statusEmailKind("CANCELLED")).toBe("ORDER_CANCELLED");
    expect(statusEmailKind("PLACED")).toBeNull();
    expect(statusEmailKind("RETURNED")).toBeNull();
  });

  it("uses the staff's wording, filling in the order number and name, escaped", () => {
    const email = orderStatusEmail(
      {
        ...ORDER,
        status: "SHIPPED",
        shippingAddress: { ...ORDER.shippingAddress, recipientName: "<i>Ali</i>" },
      },
      {
        storeUrl: STORE,
        contact: DEFAULT_STORE_CONTACT,
        wording: {
          subject: "{order} has left our shop",
          heading: "Good news, {name}",
          message: "It's with the courier.\n\nKeep your phone close.",
        },
      },
    )!;

    expect(email.subject).toBe("#1A2B3C4D has left our shop");
    expect(email.html).toContain("Good news, &lt;i&gt;Ali&lt;/i&gt;");
    expect(email.html).toContain("It's with the courier.");
    expect(email.html).toContain("Keep your phone close.");
    expect(email.text).toContain("Good news, <i>Ali</i>");
    // The cash reminder is still added automatically while it's unpaid.
    expect(email.text).toMatch(/Cash on delivery/);
  });

  it("is labelled for the email log with its status email and order", () => {
    expect(at("SHIPPED")).toMatchObject({ kind: "ORDER_SHIPPED", orderId: ORDER.id });
    expect(at("CANCELLED")).toMatchObject({ kind: "ORDER_CANCELLED", orderId: ORDER.id });
  });

  it("gives the store's saved contact details: WhatsApp, phone, email and hours", () => {
    const { html, text } = orderStatusEmail(
      { ...ORDER, status: "SHIPPED" },
      {
        storeUrl: STORE,
        contact: OTHER_CONTACT,
        wording: DEFAULT_EMAIL_WORDING.ORDER_SHIPPED,
      },
    )!;

    for (const body of [html, text]) {
      expect(body).toContain("hello@kiranabar.pk");
      expect(body).toContain("wa.me/923009998888");
    }
    expect(html).toContain("+92 300 1112222");
    expect(html).not.toContain("kiranabarofficial@gmail.com");
  });

  it("opens with the store's logo, linked to the store", () => {
    const { html } = at("SHIPPED")!;

    // The logo (2x image shown at half size), linking home; its alt text is the
    // name, for mail apps that hide images. It replaces the old text header.
    expect(html).toMatch(
      /<a href="https:\/\/kiranabar\.pk\/"[^>]*><img src="https:\/\/kiranabar\.pk\/email-logo\.png" width="110" height="14" alt="Kiranabar"/,
    );
    expect(html).not.toContain(">Kiranabar</p>");
  });
});
