import type { Order } from "@kiranabar/types";
import { mountSuspended } from "@nuxt/test-utils/runtime";
import { flushPromises } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import { clearNuxtData } from "#imports";
import { jsonResponse, mockFetchRoutes, requestedUrls } from "../../test/mock-fetch";
import { formatMoney } from "../../utils/money";
import OrderPage from "./[id].vue";
import { STORE_CONTACT_ROUTE, expectSavedContact } from "../../test/store-contact";

const ORDER: Order = {
  id: "01a1b2c3-0000-7000-8000-000000000001",
  status: "PLACED",
  autoConfirmed: false,
  paymentMethod: "CASH_ON_DELIVERY",
  paymentStatus: "UNPAID",
  items: [
    {
      id: "item-1",
      productId: "p1",
      productName: "Classic Tee",
      productSku: "TSHIRT-001",
      variantId: null,
      variantSku: null,
      variantAttributes: null,
      unitPrice: "24.99",
      quantity: 2,
      lineTotal: "49.98",
      returnedQuantity: 0,
    },
    {
      id: "item-2",
      productId: "p2",
      productName: "Hoodie",
      productSku: "HOODIE-001",
      variantId: "v1",
      variantSku: "HOODIE-RED-M",
      variantAttributes: { color: "Red", size: "M" },
      unitPrice: "55.00",
      quantity: 1,
      lineTotal: "55.00",
      returnedQuantity: 0,
    },
  ],
  subtotal: "104.98",
  shippingFee: "250.00",
  total: "354.98",
  currency: "USD",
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
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

async function mountOrder(id: string, query = "") {
  const wrapper = await mountSuspended(OrderPage, { route: `/orders/${id}${query}` });
  await flushPromises();
  return wrapper;
}

describe("Order confirmation page", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    clearNuxtData();
  });

  it("confirms the order with its items, total, and shipping address", async () => {
    mockFetchRoutes({ [`/orders/${ORDER.id}`]: () => jsonResponse({ data: ORDER }) });

    // Arriving from checkout, which adds ?placed=1.
    const wrapper = await mountOrder(ORDER.id, "?placed=1");

    expect(wrapper.find("h1").text()).toBe("Thank you! Your order has been placed.");
    expect(wrapper.text()).toContain("Status: Placed");

    const lines = wrapper.findAll("[data-order-line]").map((row) => row.text());
    expect(lines[0]).toContain("Classic Tee");
    expect(lines[0]).toContain("× 2");
    expect(lines[0]).toContain("$49.98");
    expect(lines[1]).toContain("Hoodie (Color: Red · Size: M)");

    expect(wrapper.find("[data-subtotal]").text()).toBe("$104.98");
    expect(wrapper.find("[data-shipping-fee]").text()).toBe("$250.00");
    expect(wrapper.find("[data-total]").text()).toBe("$354.98");
    expect(wrapper.findAll("address > *").map((addressLine) => addressLine.text())).toEqual([
      "Ayesha Khan",
      "House 12, Street 4, Gulberg III",
      "Near Liberty Market",
      "Lahore, Punjab 54000",
      "+92 300 1234567",
    ]);
  });

  it("says the bill goes to the delivery address, or shows the billing address", async () => {
    mockFetchRoutes({ [`/orders/${ORDER.id}`]: () => jsonResponse({ data: ORDER }) });
    const same = await mountOrder(ORDER.id);
    expect(same.get("[data-billing-address] p").text()).toBe("Same as delivery address");

    clearNuxtData();
    mockFetchRoutes({
      [`/orders/${ORDER.id}`]: () =>
        jsonResponse({
          data: {
            ...ORDER,
            billingAddress: {
              recipientName: "Khan Traders",
              line1: "Office 5, Blue Area",
              line2: null,
              city: "Islamabad",
              state: "Islamabad Capital Territory",
              postalCode: "44000",
              country: "PK",
              phone: "+923217654321",
            },
          },
        }),
    });
    const different = await mountOrder(ORDER.id);
    expect(
      different.findAll("[data-billing-address] address > *").map((line) => line.text()),
    ).toEqual([
      "Khan Traders",
      "Office 5, Blue Area",
      "Islamabad, Islamabad Capital Territory 44000",
      "+92 321 7654321",
    ]);
  });

  it("offers help with the order on WhatsApp, naming the order", async () => {
    mockFetchRoutes({ [`/orders/${ORDER.id}`]: () => jsonResponse({ data: ORDER }) });

    const wrapper = await mountOrder(ORDER.id);

    const help = wrapper.get("a[data-order-help]");
    expect(help.text()).toBe("Message us on WhatsApp");
    expect(help.attributes("href")).toBe(
      `https://wa.me/923344695252?text=${encodeURIComponent("Hi, I have a question about order #00000001")}`,
    );
  });

  it("says cash is due on delivery, then that it's been paid", async () => {
    mockFetchRoutes({ [`/orders/${ORDER.id}`]: () => jsonResponse({ data: ORDER }) });
    const unpaid = await mountOrder(ORDER.id);
    expect(unpaid.get("[data-payment]").text()).toBe(
      `Cash on delivery · Pay ${formatMoney("354.98", "USD")} when your order arrives`,
    );

    clearNuxtData();
    mockFetchRoutes({
      [`/orders/${ORDER.id}`]: () =>
        jsonResponse({ data: { ...ORDER, status: "DELIVERED", paymentStatus: "PAID" } }),
    });
    const paid = await mountOrder(ORDER.id);
    expect(paid.get("[data-payment]").text()).toBe("Cash on delivery · Paid");
  });

  it("shows free delivery as Free", async () => {
    mockFetchRoutes({
      [`/orders/${ORDER.id}`]: () =>
        jsonResponse({ data: { ...ORDER, shippingFee: "0.00", total: "104.98" } }),
    });

    const wrapper = await mountOrder(ORDER.id);

    expect(wrapper.find("[data-shipping-fee]").text()).toBe("Free");
  });

  describe("a guest's order", () => {
    const GUEST_ORDER = { ...ORDER, isGuest: true };

    it("opens with the token from its link, and asks the guest to keep the link", async () => {
      const fetchMock = mockFetchRoutes({
        [`/orders/${ORDER.id}`]: () => jsonResponse({ data: GUEST_ORDER }),
      });

      const wrapper = await mountOrder(ORDER.id, "?placed=1&token=tok123");

      expect(requestedUrls(fetchMock, `/orders/${ORDER.id}`)[0]?.searchParams.get("token")).toBe(
        "tok123",
      );
      expect(wrapper.find("h1").text()).toBe("Thank you! Your order has been placed.");
      expect(wrapper.get("[data-guest-link]").text()).toBe(
        "Bookmark this page to check on your order later — it's the only way to see it without an account. We'll send updates to ayesha@example.com.",
      );
    });

    it("cancels with the token", async () => {
      vi.stubGlobal(
        "confirm",
        vi.fn(() => true),
      );
      const fetchMock = mockFetchRoutes({
        [`/orders/${ORDER.id}`]: () => jsonResponse({ data: GUEST_ORDER }),
        [`/orders/${ORDER.id}/cancel`]: () =>
          jsonResponse({ data: { ...GUEST_ORDER, status: "CANCELLED" } }),
      });
      const wrapper = await mountOrder(ORDER.id, "?token=tok123");

      await wrapper.find("button[data-cancel-order]").trigger("click");
      await flushPromises();

      expect(
        requestedUrls(fetchMock, `/orders/${ORDER.id}/cancel`)[0]?.searchParams.get("token"),
      ).toBe("tok123");
      expect(wrapper.text()).toContain("Status: Cancelled");
    });

    it("says the link doesn't work when the token is wrong", async () => {
      mockFetchRoutes({
        [`/orders/${ORDER.id}`]: () =>
          jsonResponse({ error: { code: "NOT_FOUND", message: "Order not found" } }, 404),
      });

      const wrapper = await mountOrder(ORDER.id, "?token=wrong");

      expect(wrapper.find("h1").text()).toBe("Order not found");
    });
  });

  it("invites a review of each item once the order has been delivered", async () => {
    mockFetchRoutes({
      [`/orders/${ORDER.id}`]: () => jsonResponse({ data: { ...ORDER, status: "DELIVERED" } }),
    });

    const wrapper = await mountOrder(ORDER.id);

    const links = wrapper
      .findAll("[data-order-line] a")
      .map((link) => [link.text(), link.attributes("href")]);
    expect(links).toEqual([
      ["Write a review", "/products/p1#reviews"],
      ["Write a review", "/products/p2#reviews"],
    ]);
  });

  it("doesn't invite reviews before delivery", async () => {
    mockFetchRoutes({
      [`/orders/${ORDER.id}`]: () => jsonResponse({ data: { ...ORDER, status: "SHIPPED" } }),
    });

    const wrapper = await mountOrder(ORDER.id);

    expect(wrapper.findAll("[data-order-line] a")).toHaveLength(0);
  });

  it("says the order wasn't found for an unknown (or someone else's) order", async () => {
    mockFetchRoutes({
      "/orders/nope": () =>
        jsonResponse({ error: { code: "NOT_FOUND", message: "Order not found" } }, 404),
    });

    const wrapper = await mountOrder("nope");

    expect(wrapper.find("h1").text()).toBe("Order not found");
  });

  it("asks a signed-out visitor to sign in rather than reporting an error", async () => {
    mockFetchRoutes({
      [`/orders/${ORDER.id}`]: () =>
        jsonResponse({ error: { code: "UNAUTHORIZED", message: "Unauthorized" } }, 401),
      // The API client tries a token refresh on a 401 before giving up.
      "/auth/refresh": () =>
        jsonResponse({ error: { code: "UNAUTHORIZED", message: "No session" } }, 401),
    });

    const wrapper = await mountOrder(ORDER.id);

    expect(wrapper.find("h1").text()).toBe("Sign in to view this order");
    expect(wrapper.find(`a[href='/account?redirect=/orders/${ORDER.id}']`).text()).toBe("Sign in");
    expect(wrapper.find("[role=alert]").exists()).toBe(false);
  });

  it("is headed by the order reference when viewed later (e.g. from order history)", async () => {
    mockFetchRoutes({ [`/orders/${ORDER.id}`]: () => jsonResponse({ data: ORDER }) });

    const wrapper = await mountOrder(ORDER.id);

    expect(wrapper.find("h1").text()).toBe("Order #00000001");
    expect(wrapper.text()).not.toContain("Thank you");
    expect(wrapper.text()).toContain("Status: Placed");
  });

  describe("cancelling", () => {
    it.each(["PLACED", "CONFIRMED"] as const)(
      "cancels a %s order after confirmation",
      async (status) => {
        vi.stubGlobal(
          "confirm",
          vi.fn(() => true),
        );
        let method: string | undefined;
        mockFetchRoutes({
          [`/orders/${ORDER.id}`]: () => jsonResponse({ data: { ...ORDER, status } }),
          [`/orders/${ORDER.id}/cancel`]: (_url, init) => {
            method = init?.method;
            return jsonResponse({ data: { ...ORDER, status: "CANCELLED" } });
          },
        });
        const wrapper = await mountOrder(ORDER.id);

        await wrapper.find("button[data-cancel-order]").trigger("click");
        await flushPromises();

        expect(method).toBe("PATCH");
        expect(wrapper.text()).toContain("Status: Cancelled");
        expect(wrapper.find("[role=status]").text()).toBe("Your order has been cancelled.");
        expect(wrapper.find("button[data-cancel-order]").exists()).toBe(false);
      },
    );

    it("does nothing if the shopper doesn't confirm", async () => {
      vi.stubGlobal(
        "confirm",
        vi.fn(() => false),
      );
      const fetchMock = mockFetchRoutes({
        [`/orders/${ORDER.id}`]: () => jsonResponse({ data: ORDER }),
      });
      const wrapper = await mountOrder(ORDER.id);

      await wrapper.find("button[data-cancel-order]").trigger("click");
      await flushPromises();

      expect(fetchMock.mock.calls.some(([input]) => String(input).endsWith("/cancel"))).toBe(false);
      expect(wrapper.text()).toContain("Status: Placed");
    });

    it.each(["SHIPPED", "DELIVERED", "CANCELLED", "RETURNED"] as const)(
      "isn't offered once an order is %s",
      async (status) => {
        mockFetchRoutes({
          [`/orders/${ORDER.id}`]: () => jsonResponse({ data: { ...ORDER, status } }),
        });

        const wrapper = await mountOrder(ORDER.id);

        expect(wrapper.find("button[data-cancel-order]").exists()).toBe(false);
      },
    );

    it("shows the API's reason when cancelling is refused", async () => {
      vi.stubGlobal(
        "confirm",
        vi.fn(() => true),
      );
      mockFetchRoutes({
        [`/orders/${ORDER.id}`]: () => jsonResponse({ data: ORDER }),
        [`/orders/${ORDER.id}/cancel`]: () =>
          jsonResponse(
            {
              error: {
                code: "FORBIDDEN",
                message: "Only an order that hasn't shipped yet can be cancelled",
              },
            },
            403,
          ),
      });
      const wrapper = await mountOrder(ORDER.id);

      await wrapper.find("button[data-cancel-order]").trigger("click");
      await flushPromises();

      expect(wrapper.find("[role=alert]").text()).toContain(
        "Only an order that hasn't shipped yet can be cancelled",
      );
      expect(wrapper.text()).toContain("Status: Placed");
    });
  });

  it("links to the WhatsApp number saved in the admin", async () => {
    mockFetchRoutes({
      ...STORE_CONTACT_ROUTE,
      [`/orders/${ORDER.id}`]: () => jsonResponse({ data: ORDER }),
    });

    const wrapper = await mountOrder(ORDER.id);

    expectSavedContact(wrapper, ["whatsapp"]);
  });

  describe("refunds", () => {
    const REFUNDED: Order = {
      ...ORDER,
      status: "DELIVERED",
      refundedTotal: "79.98",
      items: [{ ...ORDER.items[0]!, returnedQuantity: 1 }, ORDER.items[1]!],
      refunds: [
        {
          id: "r1",
          amount: "24.99",
          method: "EASYPAISA",
          reference: "EP-123",
          items: [{ orderItemId: "item-1", quantity: 1 }],
          createdAt: "2026-01-05T10:00:00.000Z",
        },
        {
          id: "r2",
          amount: "54.99",
          method: "BANK_TRANSFER",
          reference: null,
          items: [],
          createdAt: "2026-01-07T10:00:00.000Z",
        },
      ],
    };

    it("lists each refund: how much, how it was paid, when, its transaction ID and what came back", async () => {
      mockFetchRoutes({ [`/orders/${ORDER.id}`]: () => jsonResponse({ data: REFUNDED }) });

      const wrapper = await mountOrder(ORDER.id);

      const section = wrapper.get("[data-refunds]");
      expect(section.get("h2").text()).toBe("Money back");
      const refunds = section.findAll("[data-refund]").map((refund) => refund.text());
      expect(refunds).toHaveLength(2);
      expect(refunds[0]).toContain(formatMoney("24.99", "USD"));
      expect(refunds[0]).toContain("to your Easypaisa account");
      expect(refunds[0]).toContain("Jan 5, 2026");
      expect(refunds[0]).toContain("Transaction ID EP-123");
      expect(refunds[0]).toContain("Returned: Classic Tee × 1");
      expect(refunds[1]).toContain(formatMoney("54.99", "USD"));
      expect(refunds[1]).toContain("by bank transfer");
      expect(refunds[1]).not.toContain("Transaction ID");
      expect(refunds[1]).not.toContain("Returned:");
    });

    it("adds what was paid back to the totals, and marks the items that came back", async () => {
      mockFetchRoutes({ [`/orders/${ORDER.id}`]: () => jsonResponse({ data: REFUNDED }) });

      const wrapper = await mountOrder(ORDER.id);

      expect(wrapper.get("[data-refunded]").text()).toBe(`−${formatMoney("79.98", "USD")}`);
      const lines = wrapper.findAll("[data-order-line]");
      expect(lines[0]!.get("[data-returned]").text()).toBe("1 returned");
      expect(lines[1]!.find("[data-returned]").exists()).toBe(false);
    });

    it("says nothing about refunds when there are none", async () => {
      mockFetchRoutes({ [`/orders/${ORDER.id}`]: () => jsonResponse({ data: ORDER }) });

      const wrapper = await mountOrder(ORDER.id);

      expect(wrapper.find("[data-refunds]").exists()).toBe(false);
      expect(wrapper.find("[data-refunded]").exists()).toBe(false);
      expect(wrapper.find("[data-returned]").exists()).toBe(false);
    });
  });
});
