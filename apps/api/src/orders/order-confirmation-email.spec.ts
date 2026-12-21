import type { Order } from "@kiranabar/types";
import { describe, expect, it } from "vitest";
import { DEFAULT_EMAIL_WORDING } from "../settings/email-wording";
import { DEFAULT_STORE_CONTACT } from "../email/store-details";
import { orderConfirmationEmail } from "./order-confirmation-email";

const OTHER_CONTACT = {
  phone: "+923001112222",
  whatsapp: "+923009998888",
  email: "hello@kiranabar.pk",
  location: "Lahore, Pakistan",
  hours: "Every day, 9:00 AM – 9:00 PM",
};

const ORDER: Order = {
  id: "01a1b2c3-0000-7000-8000-00001a2b3c4d",
  status: "PLACED",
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
  refundedTotal: "0.00",
  refunds: [],
  email: "ayesha@example.com",
  isGuest: false,
  shippingAddress: {
    recipientName: "Ayesha Khan",
    line1: "House 12, Street 4, Gulberg III",
    line2: "Near Liberty Market",
    city: "Lahore",
    state: "Punjab",
    postalCode: "54000",
    country: "PK",
    phone: "+923001234567",
  },
  billingAddress: null,
  createdAt: "2026-12-16T10:00:00.000Z",
  updatedAt: "2026-12-16T10:00:00.000Z",
};

const STORE = "https://kiranabar.pk";

describe("orderConfirmationEmail", () => {
  it("goes to the order's email, naming the order", () => {
    const email = orderConfirmationEmail(ORDER, {
      storeUrl: STORE,
      contact: DEFAULT_STORE_CONTACT,
      wording: DEFAULT_EMAIL_WORDING.ORDER_PLACED,
    });

    expect(email.to).toBe("ayesha@example.com");
    expect(email.subject).toBe("We've received your order #1A2B3C4D");
  });

  it("thanks the customer and says what happens next", () => {
    const { html, text } = orderConfirmationEmail(ORDER, {
      storeUrl: STORE,
      contact: DEFAULT_STORE_CONTACT,
      wording: DEFAULT_EMAIL_WORDING.ORDER_PLACED,
    });

    for (const body of [html, text]) {
      expect(body).toContain("Thank you for your order, Ayesha Khan!");
      expect(body).toContain("We'll call you on +92 300 1234567 to confirm your order");
      expect(body).toContain("3–5 working days");
    }
  });

  it("lists the items and the money: subtotal, delivery, total and cash due", () => {
    const { html, text } = orderConfirmationEmail(ORDER, {
      storeUrl: STORE,
      contact: DEFAULT_STORE_CONTACT,
      wording: DEFAULT_EMAIL_WORDING.ORDER_PLACED,
    });

    for (const body of [html, text]) {
      expect(body).toContain("Gold Bangle × 2");
      expect(body).toContain("Hoodie (Color: Red · Size: M) × 1");
      expect(body).toContain("Rs 2,400");
      expect(body).toContain("Rs 1,850.50");
      expect(body).toContain("Rs 4,250.50");
      expect(body).toContain("Rs 300");
      expect(body).toContain("Rs 4,550.50");
      expect(body).toContain(
        "Cash on delivery: please have Rs 4,550.50 ready when your order arrives.",
      );
    }
  });

  it("says Free when delivery cost nothing", () => {
    const { html } = orderConfirmationEmail(
      { ...ORDER, shippingFee: "0.00", total: "4250.50" },
      {
        storeUrl: STORE,
        contact: DEFAULT_STORE_CONTACT,
        wording: DEFAULT_EMAIL_WORDING.ORDER_PLACED,
      },
    );

    expect(html).toMatch(/Delivery<\/td>\s*<td[^>]*>Free<\/td>/);
  });

  it("shows where it's going, and a separate billing address when there is one", () => {
    const plain = orderConfirmationEmail(ORDER, {
      storeUrl: STORE,
      contact: DEFAULT_STORE_CONTACT,
      wording: DEFAULT_EMAIL_WORDING.ORDER_PLACED,
    });
    expect(plain.html).toContain("House 12, Street 4, Gulberg III");
    expect(plain.html).toContain("Lahore, Punjab 54000");
    expect(plain.html).not.toContain("Billing address");

    const billed = orderConfirmationEmail(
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
      {
        storeUrl: STORE,
        contact: DEFAULT_STORE_CONTACT,
        wording: DEFAULT_EMAIL_WORDING.ORDER_PLACED,
      },
    );
    expect(billed.html).toContain("Billing address");
    expect(billed.html).toContain("Khan Traders");
    expect(billed.text).toContain("Office 5, Blue Area");
  });

  it("links to the order and to tracking -- a guest's link carries their access token", () => {
    const account = orderConfirmationEmail(ORDER, {
      storeUrl: STORE,
      contact: DEFAULT_STORE_CONTACT,
      wording: DEFAULT_EMAIL_WORDING.ORDER_PLACED,
    });
    expect(account.html).toContain(`href="${STORE}/orders/${ORDER.id}"`);
    expect(account.html).toContain(`href="${STORE}/track-order?order=%231A2B3C4D"`);

    const guest = orderConfirmationEmail(
      { ...ORDER, isGuest: true },
      {
        storeUrl: STORE,
        contact: DEFAULT_STORE_CONTACT,
        wording: DEFAULT_EMAIL_WORDING.ORDER_PLACED,
        accessToken: "tok123",
      },
    );
    expect(guest.html).toContain(`href="${STORE}/orders/${ORDER.id}?token=tok123"`);
    expect(guest.text).toContain(`${STORE}/orders/${ORDER.id}?token=tok123`);
  });

  it("ends with how to reach the store", () => {
    const { html, text } = orderConfirmationEmail(ORDER, {
      storeUrl: STORE,
      contact: DEFAULT_STORE_CONTACT,
      wording: DEFAULT_EMAIL_WORDING.ORDER_PLACED,
    });

    expect(html).toContain('href="https://wa.me/923344695252"');
    expect(html).toContain("kiranabarofficial@gmail.com");
    expect(text).toContain("+92 334 4695252");
    expect(html).toContain(`href="${STORE}/policies/returns"`);
  });

  it("escapes what customers typed, so it can't add HTML to the email", () => {
    const { html } = orderConfirmationEmail(
      {
        ...ORDER,
        shippingAddress: { ...ORDER.shippingAddress, recipientName: '<img src=x onerror="x">' },
      },
      {
        storeUrl: STORE,
        contact: DEFAULT_STORE_CONTACT,
        wording: DEFAULT_EMAIL_WORDING.ORDER_PLACED,
      },
    );

    expect(html).not.toContain("<img src=x");
    expect(html).toContain("&lt;img src=x onerror=&quot;x&quot;&gt;");
  });

  it("uses the staff's wording, filling in the order number and name, escaped", () => {
    const email = orderConfirmationEmail(
      { ...ORDER, shippingAddress: { ...ORDER.shippingAddress, recipientName: "<b>Ayesha</b>" } },
      {
        storeUrl: STORE,
        contact: DEFAULT_STORE_CONTACT,
        wording: {
          subject: "Thanks! Order {order} is in",
          heading: "Shukriya, {name}",
          message: "We got order {order}.\n\nWe'll be quick.",
        },
      },
    );

    expect(email.subject).toBe("Thanks! Order #1A2B3C4D is in");
    expect(email.html).toContain("Shukriya, &lt;b&gt;Ayesha&lt;/b&gt;");
    expect(email.html).toContain("We got order #1A2B3C4D.");
    expect(email.html).toContain("We'll be quick.");
    expect(email.text).toContain("Shukriya, <b>Ayesha</b>");
    expect(email.text).toContain("We got order #1A2B3C4D.\n\nWe'll be quick.");
    // The order's own details are still added automatically.
    expect(email.text).toContain("to confirm your order");
  });

  it("tells a customer confirmed automatically that no call is coming", () => {
    const { html, text } = orderConfirmationEmail(
      { ...ORDER, status: "CONFIRMED", autoConfirmed: true },
      {
        storeUrl: STORE,
        contact: DEFAULT_STORE_CONTACT,
        wording: DEFAULT_EMAIL_WORDING.ORDER_PLACED,
      },
    );

    for (const body of [html, text]) {
      expect(body).toContain(
        "Your order is confirmed and we'll send it out soon. Delivery usually takes 3–5 working days.",
      );
      expect(body).not.toContain("to confirm your order");
    }
  });

  it("is labelled for the email log: the order confirmation, for this order", () => {
    expect(
      orderConfirmationEmail(ORDER, {
        storeUrl: STORE,
        contact: DEFAULT_STORE_CONTACT,
        wording: DEFAULT_EMAIL_WORDING.ORDER_PLACED,
      }),
    ).toMatchObject({ kind: "ORDER_PLACED", orderId: ORDER.id });
  });

  it("gives the store's saved contact details: WhatsApp, phone, email and hours", () => {
    const { html, text } = orderConfirmationEmail(ORDER, {
      storeUrl: STORE,
      contact: OTHER_CONTACT,
      wording: DEFAULT_EMAIL_WORDING.ORDER_PLACED,
    });

    for (const body of [html, text]) {
      expect(body).toContain("hello@kiranabar.pk");
      expect(body).toContain("wa.me/923009998888");
    }
    expect(html).toContain("+92 300 1112222");
    expect(html).not.toContain("kiranabarofficial@gmail.com");
    expect(text).toContain("Every day, 9:00 AM – 9:00 PM");
  });

  it("opens with the store's logo, linked to the store", () => {
    const { html } = orderConfirmationEmail(ORDER, {
      storeUrl: STORE,
      contact: DEFAULT_STORE_CONTACT,
      wording: DEFAULT_EMAIL_WORDING.ORDER_PLACED,
    });

    // The logo (2x image shown at half size), linking home; its alt text is the
    // name, for mail apps that hide images. It replaces the old text header.
    expect(html).toMatch(
      /<a href="https:\/\/kiranabar\.pk\/"[^>]*><img src="https:\/\/kiranabar\.pk\/email-logo\.png" width="110" height="14" alt="Kiranabar"/,
    );
    expect(html).not.toContain(">Kiranabar</p>");
  });
});
