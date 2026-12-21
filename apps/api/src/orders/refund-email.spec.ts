import type { Order, OrderRefund } from "@kiranabar/types";
import { describe, expect, it } from "vitest";
import { DEFAULT_EMAIL_WORDING } from "../settings/email-wording";
import { DEFAULT_STORE_CONTACT } from "../email/store-details";
import { refundEmail } from "./refund-email";

const OTHER_CONTACT = {
  phone: "+923001112222",
  whatsapp: "+923009998888",
  email: "hello@kiranabar.pk",
  location: "Lahore, Pakistan",
  hours: "Every day, 9:00 AM – 9:00 PM",
};

const ORDER = {
  id: "01a1b2c3-0000-7000-8000-00001a2b3c4d",
  status: "DELIVERED",
  autoConfirmed: false,
  paymentMethod: "CASH_ON_DELIVERY",
  paymentStatus: "PAID",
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
      returnedQuantity: 1,
    },
    {
      id: "item-2",
      productId: "p2",
      productName: "Hoodie",
      productSku: "HOODIE-1",
      variantId: "v1",
      variantSku: "HOODIE-1-RED-M",
      variantAttributes: { color: "Red", size: "M" },
      unitPrice: "1850.50",
      quantity: 1,
      lineTotal: "1850.50",
      returnedQuantity: 0,
    },
  ],
  subtotal: "4250.50",
  shippingFee: "300.00",
  total: "4550.50",
  currency: "PKR",
  refundedTotal: "1200.00",
  refunds: [],
  email: "ayesha@example.com",
  isGuest: false,
  shippingAddress: {
    recipientName: "Ayesha Khan",
    line1: "12 Mall Road",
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
} satisfies Order;

const REFUND: OrderRefund = {
  id: "r1",
  amount: "1200.00",
  method: "JAZZCASH",
  reference: "TX-88213",
  items: [{ orderItemId: "item-1", quantity: 1 }],
  createdAt: "2026-12-20T10:00:00.000Z",
};

const STORE = "https://kiranabar.pk";
const email = (order: Order = ORDER, refund: OrderRefund = REFUND) =>
  refundEmail(order, refund, {
    storeUrl: STORE,
    contact: DEFAULT_STORE_CONTACT,
    wording: DEFAULT_EMAIL_WORDING.REFUND_SENT,
  });

describe("refundEmail", () => {
  it("tells the customer their refund is on its way, in the default wording", () => {
    const { to, subject, html, text } = email();

    expect(to).toBe("ayesha@example.com");
    expect(subject).toBe("Your refund for order #1A2B3C4D is on its way");
    for (const body of [html, text]) {
      expect(body).toContain("Your refund has been sent, Ayesha Khan");
      expect(body).toContain("it may take a little while to show in your account");
    }
  });

  it("says how much, how it was paid back, and the transaction reference", () => {
    const { html, text } = email();

    for (const body of [html, text]) {
      expect(body).toContain("Rs 1,200");
      expect(body).toContain("JazzCash");
      expect(body).toContain("TX-88213");
    }
  });

  it("leaves the reference out when there isn't one", () => {
    const { text } = email(ORDER, { ...REFUND, method: "BANK_TRANSFER", reference: null });

    expect(text).toContain("Bank transfer");
    expect(text).not.toContain("Reference");
  });

  it("lists what came back, and nothing when nothing did", () => {
    expect(email().text).toContain("Returned: Gold Bangle × 1");
    expect(email(ORDER, { ...REFUND, items: [] }).text).not.toContain("Returned:");
  });

  it("shows the total refunded so far when there's been more than one refund", () => {
    expect(email().text).not.toContain("Refunded so far");
    expect(
      email({ ...ORDER, refundedTotal: "1500.00" }, { ...REFUND, amount: "300.00" }).text,
    ).toContain("Refunded so far on this order: Rs 1,500");
  });

  it("links an account's order page, and a guest to tracking", () => {
    expect(email().html).toContain(`href="${STORE}/orders/${ORDER.id}"`);
    expect(email({ ...ORDER, isGuest: true }).html).toContain(
      `href="${STORE}/track-order?order=%231A2B3C4D"`,
    );
  });

  it("escapes what people typed", () => {
    const { html } = email(
      { ...ORDER, shippingAddress: { ...ORDER.shippingAddress, recipientName: "<b>A</b>" } },
      { ...REFUND, reference: "<script>x</script>" },
    );

    expect(html).not.toContain("<b>A</b>");
    expect(html).not.toContain("<script>x</script>");
    expect(html).toContain("&lt;script&gt;");
  });

  it("is labelled for the email log: a refund, for this order", () => {
    expect(email()).toMatchObject({ kind: "REFUND_SENT", orderId: ORDER.id });
  });

  it("gives the store's saved contact details: WhatsApp, phone, email and hours", () => {
    const { html, text } = refundEmail(ORDER, REFUND, {
      storeUrl: STORE,
      contact: OTHER_CONTACT,
      wording: DEFAULT_EMAIL_WORDING.REFUND_SENT,
    });

    for (const body of [html, text]) {
      expect(body).toContain("hello@kiranabar.pk");
      expect(body).toContain("wa.me/923009998888");
    }
    expect(html).toContain("+92 300 1112222");
    expect(html).not.toContain("kiranabarofficial@gmail.com");
  });

  it("opens with the store's logo, linked to the store", () => {
    const { html } = email();

    // The logo (2x image shown at half size), linking home; its alt text is the
    // name, for mail apps that hide images. It replaces the old text header.
    expect(html).toMatch(
      /<a href="https:\/\/kiranabar\.pk\/"[^>]*><img src="https:\/\/kiranabar\.pk\/email-logo\.png" width="110" height="14" alt="Kiranabar"/,
    );
    expect(html).not.toContain(">Kiranabar</p>");
  });
});
