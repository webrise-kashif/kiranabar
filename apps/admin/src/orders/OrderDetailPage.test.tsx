import type { CustomerOrderHistory, Order } from "@kiranabar/types";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { jsonResponse, mockFetchRoutes } from "../test/mock-fetch";
import { OrderDetailPage } from "./OrderDetailPage";

const PLACED_ORDER: Order = {
  id: "o1",
  status: "PLACED",
  autoConfirmed: false,
  paymentMethod: "CASH_ON_DELIVERY",
  paymentStatus: "UNPAID",
  items: [
    {
      id: "item-1",
      productId: "p1",
      productName: "Gold Bangle",
      productSku: "BANGLE-001",
      variantId: null,
      variantSku: null,
      variantAttributes: null,
      unitPrice: "1500.00",
      quantity: 3,
      lineTotal: "4500.00",
      returnedQuantity: 0,
    },
  ],
  subtotal: "4500.00",
  shippingFee: "250.00",
  total: "4750.00",
  currency: "PKR",
  refundedTotal: "0.00",
  refunds: [],
  email: "ayesha@example.com",
  isGuest: true,
  shippingAddress: {
    recipientName: "Ayesha Khan",
    line1: "House 12, Street 4, Gulberg III",
    line2: "Near Liberty Market",
    city: "Lahore",
    state: "Punjab",
    postalCode: null,
    country: "PK",
    phone: "+923001234567",
  },
  billingAddress: null,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

const NO_HISTORY: CustomerOrderHistory = {
  phone: "+923001234567",
  orders: 0,
  delivered: 0,
  cancelled: 0,
  returned: 0,
};

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/orders/:id" element={<OrderDetailPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

/** Mocks the order (and its customer history), plus any extra routes. */
function mockOrder(
  order: Order,
  extra: Parameters<typeof mockFetchRoutes>[0] = {},
  history: CustomerOrderHistory = NO_HISTORY,
) {
  mockFetchRoutes({
    "GET /orders/o1": () => jsonResponse({ data: order }),
    "GET /orders/o1/customer-history": () => jsonResponse({ data: history }),
    ...extra,
  });
}

/** The status sent by each PATCH /orders/o1/status call. */
function sentStatuses(): string[] {
  return vi
    .mocked(fetch)
    .mock.calls.filter(([url, init]) => String(url).endsWith("/orders/o1/status") && init)
    .map(([, init]) => (JSON.parse(init!.body as string) as { status: string }).status);
}

describe("OrderDetailPage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("shows the items, the totals with delivery, and the cash-on-delivery payment", async () => {
    mockOrder(PLACED_ORDER);

    renderAt("/orders/o1");

    expect(await screen.findByText("Gold Bangle")).toBeInTheDocument();
    const summary = screen.getByRole("region", { name: "Summary" });
    expect(within(summary).getByText("Placed")).toBeInTheDocument();
    expect(within(summary).getByText("Cash on delivery · Unpaid")).toBeInTheDocument();
    expect(within(summary).getByText("4500.00 PKR")).toBeInTheDocument();
    expect(within(summary).getByText("250.00 PKR")).toBeInTheDocument();
    expect(within(summary).getByText("4750.00 PKR")).toBeInTheDocument();
  });

  it("shows who to call and where to deliver, marking a guest order", async () => {
    mockOrder(PLACED_ORDER);

    renderAt("/orders/o1");

    const customer = await screen.findByRole("region", { name: "Customer" });
    expect(within(customer).getByText("Guest")).toBeInTheDocument();
    expect(within(customer).getByRole("link", { name: "+92 300 1234567" })).toHaveAttribute(
      "href",
      "tel:+923001234567",
    );
    expect(within(customer).getByRole("link", { name: "ayesha@example.com" })).toHaveAttribute(
      "href",
      "mailto:ayesha@example.com",
    );
    expect(within(customer).getByText(/House 12, Street 4, Gulberg III/)).toBeInTheDocument();
    expect(within(customer).getByText(/Near Liberty Market/)).toBeInTheDocument();
    expect(within(customer).getByText(/Lahore, Punjab/)).toBeInTheDocument();
  });

  it("offers a WhatsApp chat with the buyer next to their number, about this order", async () => {
    mockOrder({ ...PLACED_ORDER, id: "01938a4b-0000-7000-8000-00001a2b3c4d" });

    renderAt("/orders/o1");

    const customer = await screen.findByRole("region", { name: "Customer" });
    const whatsapp = within(customer).getByRole("link", {
      name: "WhatsApp Ayesha Khan on +92 300 1234567",
    });
    expect(whatsapp).toHaveTextContent("WhatsApp");
    const url = new URL(whatsapp.getAttribute("href") ?? "");
    expect(url.origin + url.pathname).toBe("https://wa.me/923001234567");
    // wa.me can't carry buttons: the buyer replies YES or NO, and staff
    // confirm or cancel here.
    expect(url.searchParams.get("text")).toBe(
      "Hi Ayesha Khan, this is Kiranabar about your order #1A2B3C4D " +
        "(Rs 4,750, cash on delivery). Please confirm your order: " +
        "reply YES to confirm or NO to cancel.",
    );
    // A new tab, so the order stays open here.
    expect(whatsapp).toHaveAttribute("target", "_blank");
    expect(whatsapp).toHaveAttribute("rel", "noopener noreferrer");
    // The number itself still places a call.
    expect(within(customer).getByRole("link", { name: "+92 300 1234567" })).toHaveAttribute(
      "href",
      "tel:+923001234567",
    );
  });

  it("asks for confirmation on WhatsApp only while the order waits for it", async () => {
    mockOrder({ ...PLACED_ORDER, id: "01938a4b-0000-7000-8000-00001a2b3c4d", status: "SHIPPED" });

    renderAt("/orders/o1");

    const customer = await screen.findByRole("region", { name: "Customer" });
    const whatsapp = within(customer).getByRole("link", { name: /^WhatsApp Ayesha Khan/ });
    expect(new URL(whatsapp.getAttribute("href") ?? "").searchParams.get("text")).toBe(
      "Hi Ayesha Khan, this is Kiranabar about your order #1A2B3C4D.",
    );
  });

  it("shows the billing address, or that it's the same as delivery", async () => {
    mockOrder(PLACED_ORDER);
    const { unmount } = renderAt("/orders/o1");
    const same = await screen.findByRole("region", { name: "Customer" });
    expect(within(same).getByText("Same as delivery address")).toBeInTheDocument();
    unmount();

    mockOrder({
      ...PLACED_ORDER,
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
    });
    renderAt("/orders/o1");
    const customer = await screen.findByRole("region", { name: "Customer" });
    const billing = within(customer).getByRole("group", { name: "Billing address" });
    expect(billing).toHaveTextContent("Khan Traders");
    expect(billing).toHaveTextContent("Office 5, Blue Area");
    expect(billing).toHaveTextContent("Islamabad, Islamabad Capital Territory 44000");
    expect(within(billing).getByRole("link", { name: "+92 321 7654321" })).toHaveAttribute(
      "href",
      "tel:+923217654321",
    );
  });

  it("says when this is the first order from the number", async () => {
    mockOrder(PLACED_ORDER);

    renderAt("/orders/o1");

    expect(await screen.findByText("First order from this number.")).toBeInTheDocument();
  });

  it("warns about earlier orders that were refused or cancelled", async () => {
    mockOrder(
      PLACED_ORDER,
      {},
      { ...NO_HISTORY, orders: 4, delivered: 1, returned: 2, cancelled: 1 },
    );

    renderAt("/orders/o1");

    const history = await screen.findByRole("status", { name: "Order history for this number" });
    expect(history).toHaveTextContent(
      "4 earlier orders from this number: 1 delivered, 2 returned, 1 cancelled.",
    );
    expect(history).toHaveTextContent("Call to confirm before shipping.");
  });

  it("shows the refunds of a delivered order, and records new ones there", async () => {
    mockOrder({ ...PLACED_ORDER, status: "DELIVERED", paymentStatus: "PAID" });

    renderAt("/orders/o1");

    const refunds = await screen.findByRole("region", { name: "Refunds" });
    expect(within(refunds).getByRole("button", { name: "Record a refund" })).toBeInTheDocument();
  });

  it("lists the emails this order sent, how each went, with a preview", async () => {
    mockOrder(PLACED_ORDER, {
      "GET /emails": () =>
        jsonResponse({
          data: {
            items: [
              {
                id: "e1",
                to: "ayesha@example.com",
                subject: "We've received your order #O1",
                kind: "ORDER_PLACED",
                orderId: "o1",
                status: "SENT",
                error: null,
                createdAt: "2026-01-01T00:01:00.000Z",
              },
              {
                id: "e2",
                to: "orders@kiranabar.pk",
                subject: "New order #O1",
                kind: "NEW_ORDER_TO_STORE",
                orderId: "o1",
                status: "FAILED",
                error: "Invalid login",
                createdAt: "2026-01-01T00:01:00.000Z",
              },
            ],
            total: 2,
            page: 1,
            pageSize: 50,
          },
        }),
    });

    renderAt("/orders/o1");

    const emails = await screen.findByRole("region", { name: "Emails" });
    const [first, second] = within(emails).getAllByRole("listitem");
    expect(first).toHaveTextContent("Order confirmation");
    expect(first).toHaveTextContent("ayesha@example.com");
    expect(first).toHaveTextContent("Sent");
    expect(within(first!).getByRole("link", { name: "Preview" })).toHaveAttribute(
      "href",
      "/emails/e1",
    );
    expect(second).toHaveTextContent("Failed");
    expect(second).toHaveTextContent("Invalid login");
    const asked = vi
      .mocked(fetch)
      .mock.calls.map(([url]) => String(url))
      .find((url) => url.includes("/emails?"));
    expect(asked).toContain("orderId=o1");
  });

  it("says when an order was confirmed automatically, so no one called", async () => {
    mockOrder({ ...PLACED_ORDER, status: "CONFIRMED", autoConfirmed: true });

    renderAt("/orders/o1");

    expect(
      await screen.findByText(
        "Confirmed automatically — a returning customer with a clean record, so no call was made.",
      ),
    ).toBeInTheDocument();
  });

  it("doesn't say so for an order staff confirmed", async () => {
    mockOrder({ ...PLACED_ORDER, status: "CONFIRMED" });

    renderAt("/orders/o1");

    await screen.findByRole("heading", { name: "Order o1" });
    expect(screen.queryByText(/Confirmed automatically/)).toBeNull();
  });

  it("confirms a placed order, then offers to ship it", async () => {
    mockOrder(PLACED_ORDER, {
      "PATCH /orders/o1/status": () =>
        jsonResponse({ data: { ...PLACED_ORDER, status: "CONFIRMED" } }),
    });
    renderAt("/orders/o1");
    const user = userEvent.setup();

    await user.click(await screen.findByRole("button", { name: "Confirm order" }));

    expect(sentStatuses()).toEqual(["CONFIRMED"]);
    expect(await screen.findByRole("button", { name: "Mark as shipped" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cancel order" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Confirm order" })).not.toBeInTheDocument();
  });

  it("offers delivered or returned once shipped", async () => {
    mockOrder({ ...PLACED_ORDER, status: "SHIPPED" });

    renderAt("/orders/o1");

    expect(await screen.findByRole("button", { name: "Mark as delivered" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Mark as returned" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Cancel order" })).not.toBeInTheDocument();
  });

  it("asks before cancelling, and does nothing if the answer is no", async () => {
    const confirm = vi.fn(() => false);
    vi.stubGlobal("confirm", confirm);
    mockOrder(PLACED_ORDER);
    renderAt("/orders/o1");
    const user = userEvent.setup();

    await user.click(await screen.findByRole("button", { name: "Cancel order" }));

    expect(confirm).toHaveBeenCalledWith("Cancel this order? Its stock goes back on sale.");
    expect(sentStatuses()).toEqual([]);
  });

  it("cancels once confirmed", async () => {
    vi.stubGlobal(
      "confirm",
      vi.fn(() => true),
    );
    mockOrder(PLACED_ORDER, {
      "PATCH /orders/o1/status": () =>
        jsonResponse({ data: { ...PLACED_ORDER, status: "CANCELLED" } }),
    });
    renderAt("/orders/o1");
    const user = userEvent.setup();

    await user.click(await screen.findByRole("button", { name: "Cancel order" }));

    expect(sentStatuses()).toEqual(["CANCELLED"]);
    expect(await screen.findByText("Cancelled")).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("asks before recording a return", async () => {
    const confirm = vi.fn(() => true);
    vi.stubGlobal("confirm", confirm);
    mockOrder(
      { ...PLACED_ORDER, status: "SHIPPED" },
      {
        "PATCH /orders/o1/status": () =>
          jsonResponse({ data: { ...PLACED_ORDER, status: "RETURNED" } }),
      },
    );
    renderAt("/orders/o1");
    const user = userEvent.setup();

    await user.click(await screen.findByRole("button", { name: "Mark as returned" }));

    expect(confirm).toHaveBeenCalledWith(
      "Mark this order as returned (refused or sent back)? Its stock goes back on sale.",
    );
    expect(sentStatuses()).toEqual(["RETURNED"]);
    expect(await screen.findByText("Returned")).toBeInTheDocument();
  });

  it.each([
    ["PLACED", "Confirming or cancelling emails the customer."],
    ["CONFIRMED", "Shipping or cancelling emails the customer."],
    ["SHIPPED", "Marking as delivered emails the customer. Marking as returned doesn't."],
  ] as const)("says which of the %s order's actions email the customer", async (status, note) => {
    mockOrder({ ...PLACED_ORDER, status });

    renderAt("/orders/o1");

    const summary = await screen.findByRole("region", { name: "Summary" });
    expect(within(summary).getByText(note)).toBeInTheDocument();
  });

  it.each(["DELIVERED", "CANCELLED", "RETURNED"] as const)(
    "has no email note once a %s order has nothing left to do",
    async (status) => {
      mockOrder({ ...PLACED_ORDER, status });

      renderAt("/orders/o1");

      await screen.findByText("Gold Bangle");
      expect(screen.queryByText(/emails the customer/)).not.toBeInTheDocument();
    },
  );

  it("shows a delivered order as paid, with nothing left to do", async () => {
    mockOrder({ ...PLACED_ORDER, status: "DELIVERED", paymentStatus: "PAID" });

    renderAt("/orders/o1");

    expect(await screen.findByText("Cash on delivery · Paid")).toBeInTheDocument();
    expect(screen.getByText("Delivered")).toBeInTheDocument();
    // No more status moves; recording a refund is the only thing to do.
    expect(screen.getAllByRole("button").map((button) => button.textContent)).toEqual([
      "Record a refund",
    ]);
  });

  it("shows the API's reason when a move is refused", async () => {
    mockOrder(PLACED_ORDER, {
      "PATCH /orders/o1/status": () =>
        jsonResponse(
          {
            error: {
              code: "CONFLICT",
              message: "Order changed while you were updating it -- refetch and try again",
            },
          },
          409,
        ),
    });
    renderAt("/orders/o1");
    const user = userEvent.setup();

    await user.click(await screen.findByRole("button", { name: "Confirm order" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Order changed while you were updating it",
    );
  });
});
