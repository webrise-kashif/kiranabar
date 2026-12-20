import type { CustomerOrderHistory, Order } from "@kiranabar/types";
import { describe, expect, it } from "vitest";
import { newOrderEmail } from "./new-order-email";

const ORDER: Order = {
  id: "01a1b2c3-0000-7000-8000-00001a2b3c4d",
  status: "PLACED",
  autoConfirmed: false,
  paymentMethod: "CASH_ON_DELIVERY",
  paymentStatus: "UNPAID",
  items: [
    {
      id: "item-1",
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
    {
      id: "item-2",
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
  subtotal: "4250.50",
  shippingFee: "300.00",
  total: "4550.50",
  currency: "PKR",
  refundedTotal: "0.00",
  refunds: [],
  email: "ayesha@example.com",
  isGuest: true,
  shippingAddress: {
    recipientName: "Ayesha Khan",
    line1: "House 12, Street 4, Gulberg III",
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

const NO_HISTORY: CustomerOrderHistory = {
  phone: "+923001234567",
  orders: 0,
  delivered: 0,
  cancelled: 0,
  returned: 0,
};

const OPTIONS = {
  to: ["orders@kiranabar.pk", "owner@example.com"],
  adminUrl: "https://admin.kiranabar.pk",
  history: NO_HISTORY,
};

describe("newOrderEmail", () => {
  it("goes to the staff, with replies going to the customer", () => {
    const email = newOrderEmail(ORDER, OPTIONS);

    expect(email.to).toBe("orders@kiranabar.pk, owner@example.com");
    expect(email.replyTo).toBe("ayesha@example.com");
  });

  it("says who, how much and where in the subject, to act on from the inbox", () => {
    expect(newOrderEmail(ORDER, OPTIONS).subject).toBe(
      "New order #1A2B3C4D — Rs 4,550.50 — Ayesha Khan, Lahore",
    );
  });

  it("gives everything needed for the confirmation call", () => {
    const { html, text } = newOrderEmail(ORDER, OPTIONS);

    expect(html).toContain('href="tel:+923001234567"');
    expect(html).toContain("+92 300 1234567");
    expect(html).toContain('href="https://wa.me/923001234567"');
    expect(html).toContain('href="mailto:ayesha@example.com"');
    expect(html).toContain("Guest checkout");
    expect(text).toContain("Call to confirm: +92 300 1234567");
    expect(newOrderEmail({ ...ORDER, isGuest: false }, OPTIONS).html).toContain("Customer account");
  });

  it("says when an order was confirmed automatically, so no one calls", () => {
    const history = { ...NO_HISTORY, orders: 2, delivered: 2 };
    const { html, text } = newOrderEmail(
      { ...ORDER, status: "CONFIRMED", autoConfirmed: true },
      { ...OPTIONS, history },
    );

    for (const body of [html, text]) {
      expect(body).toContain("Confirmed automatically — returning customer with a clean record");
      expect(body).not.toContain("Call to confirm");
    }
    // Still reachable if something comes up.
    expect(html).toContain('href="tel:+923001234567"');
  });

  it("says when it's the first order from the number", () => {
    const { html, text } = newOrderEmail(ORDER, OPTIONS);

    expect(html).toContain("First order from this number.");
    expect(text).toContain("First order from this number.");
  });

  it("warns when earlier orders to the number were refused or cancelled", () => {
    const { html } = newOrderEmail(ORDER, {
      ...OPTIONS,
      history: { ...NO_HISTORY, orders: 4, delivered: 1, returned: 2, cancelled: 1 },
    });

    expect(html).toContain(
      "4 earlier orders from this number: 1 delivered, 2 returned, 1 cancelled.",
    );
    expect(html).toContain("Some were refused or cancelled — confirm carefully.");
  });

  it("leaves the history out when it couldn't be looked up", () => {
    const { html } = newOrderEmail(ORDER, { ...OPTIONS, history: null });

    expect(html).not.toContain("from this number");
  });

  it("lists what to pack, with SKUs, and the cash to collect", () => {
    const { html, text } = newOrderEmail(ORDER, OPTIONS);

    for (const body of [html, text]) {
      expect(body).toContain("Hoodie (Color: Red · Size: M) × 1");
      expect(body).toContain("HOODIE-1-RED-M");
      expect(body).toContain("Gold Bangle × 2");
      expect(body).toContain("BANGLE-1");
      expect(body).toContain("Rs 300");
      expect(body).toContain("Cash on delivery: collect Rs 4,550.50");
    }
  });

  it("shows the delivery address, and the billing address when different", () => {
    expect(newOrderEmail(ORDER, OPTIONS).html).toContain("House 12, Street 4, Gulberg III");
    expect(newOrderEmail(ORDER, OPTIONS).html).not.toContain("Billing address");

    const billed = newOrderEmail(
      {
        ...ORDER,
        billingAddress: {
          recipientName: "Khan Traders",
          line1: "Office 5, Blue Area",
          line2: null,
          city: "Islamabad",
          state: "Islamabad Capital Territory",
          postalCode: null,
          country: "PK",
          phone: null,
        },
      },
      OPTIONS,
    );
    expect(billed.html).toContain("Billing address");
    expect(billed.html).toContain("Khan Traders");
  });

  it("links straight to the order in the admin portal", () => {
    const { html, text } = newOrderEmail(ORDER, OPTIONS);

    expect(html).toContain(`href="https://admin.kiranabar.pk/orders/${ORDER.id}"`);
    expect(text).toContain(`https://admin.kiranabar.pk/orders/${ORDER.id}`);
  });

  it("escapes what the customer typed", () => {
    const { html, subject } = newOrderEmail(
      {
        ...ORDER,
        shippingAddress: { ...ORDER.shippingAddress, recipientName: "<b>Ayesha</b>" },
      },
      OPTIONS,
    );

    expect(html).not.toContain("<b>Ayesha</b>");
    expect(html).toContain("&lt;b&gt;Ayesha&lt;/b&gt;");
    // A subject is plain text -- nothing to escape there.
    expect(subject).toContain("<b>Ayesha</b>");
  });

  it("is labelled for the email log: the store's new-order email, for this order", () => {
    expect(newOrderEmail(ORDER, OPTIONS)).toMatchObject({
      kind: "NEW_ORDER_TO_STORE",
      orderId: ORDER.id,
    });
  });
});
