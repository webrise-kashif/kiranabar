import type { Order } from "@kiranabar/types";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { jsonResponse, mockFetchRoutes } from "../test/mock-fetch";
import { RefundsSection } from "./RefundsSection";

// Real order item ids are UUIDs, which the refund rules check.
const I1 = "01938a4b-0000-7000-8000-0000000000a1";
const I2 = "01938a4b-0000-7000-8000-0000000000a2";

const LINE = {
  productId: "p1",
  productSku: "SKU",
  variantId: null,
  variantSku: null,
  variantAttributes: null,
  returnedQuantity: 0,
};

const DELIVERED: Order = {
  id: "o1",
  status: "DELIVERED",
  autoConfirmed: false,
  paymentMethod: "CASH_ON_DELIVERY",
  paymentStatus: "PAID",
  items: [
    {
      ...LINE,
      id: I1,
      productName: "Gold Bangle",
      unitPrice: "1500.00",
      quantity: 3,
      lineTotal: "4500.00",
    },
    {
      ...LINE,
      id: I2,
      productName: "Steel Pot",
      unitPrice: "250.00",
      quantity: 1,
      lineTotal: "250.00",
    },
  ],
  subtotal: "4750.00",
  shippingFee: "0.00",
  total: "4750.00",
  currency: "PKR",
  refundedTotal: "0.00",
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
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-05T00:00:00.000Z",
};

const REFUNDED: Order = {
  ...DELIVERED,
  refundedTotal: "1500.00",
  items: [{ ...DELIVERED.items[0]!, returnedQuantity: 1 }, DELIVERED.items[1]!],
  refunds: [
    {
      id: "r1",
      amount: "1500.00",
      method: "JAZZCASH",
      reference: "TX-88213",
      items: [{ orderItemId: I1, quantity: 1 }],
      createdAt: "2026-01-08T10:00:00.000Z",
    },
  ],
};

function renderSection(order: Order, onRefunded = vi.fn()) {
  render(<RefundsSection order={order} onRefunded={onRefunded} />);
  return { onRefunded };
}

describe("RefundsSection", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("isn't shown for an order that was never paid", () => {
    renderSection({ ...DELIVERED, status: "SHIPPED", paymentStatus: "UNPAID" });

    expect(screen.queryByRole("region", { name: "Refunds" })).toBeNull();
  });

  it("says nothing's been refunded yet on a delivered order, and how much could be", () => {
    renderSection(DELIVERED);

    const section = screen.getByRole("region", { name: "Refunds" });
    expect(section).toHaveTextContent("Nothing refunded yet. Up to 4750.00 PKR can be refunded.");
    expect(within(section).getByRole("button", { name: "Record a refund" })).toBeInTheDocument();
  });

  it("lists each refund: when, how much, how, its reference, and what came back", () => {
    renderSection(REFUNDED);

    const section = screen.getByRole("region", { name: "Refunds" });
    expect(section).toHaveTextContent("Refunded 1500.00 of 4750.00 PKR.");
    const [refund] = within(section).getAllByRole("listitem");
    expect(refund).toHaveTextContent("1500.00 PKR");
    expect(refund).toHaveTextContent("JazzCash");
    expect(refund).toHaveTextContent("TX-88213");
    expect(refund).toHaveTextContent("Gold Bangle × 1 back in stock");
    expect(refund).toHaveTextContent(new Date("2026-01-08T10:00:00.000Z").toLocaleDateString());
  });

  it("records a refund with the items that came back, and passes on the updated order", async () => {
    let sent: unknown;
    mockFetchRoutes({
      "POST /orders/o1/refunds": (init) => {
        sent = JSON.parse(init?.body as string);
        return jsonResponse({ data: REFUNDED }, 201);
      },
    });
    const { onRefunded } = renderSection(DELIVERED);
    const user = userEvent.setup();

    await user.click(screen.getByRole("button", { name: "Record a refund" }));
    await user.type(screen.getByLabelText(/^Amount/), "1500");
    await user.selectOptions(screen.getByLabelText("Paid back by"), "JazzCash");
    await user.type(screen.getByLabelText(/^Transaction reference/), "TX-88213");
    await user.click(screen.getByRole("checkbox", { name: "Gold Bangle came back" }));
    const quantity = screen.getByLabelText("How many Gold Bangle came back");
    await user.clear(quantity);
    await user.type(quantity, "1");
    await user.click(screen.getByRole("button", { name: "Save refund" }));

    expect(await screen.findByRole("status")).toHaveTextContent(
      "Refund recorded — the customer has been emailed.",
    );
    expect(sent).toEqual({
      amount: "1500",
      method: "JAZZCASH",
      reference: "TX-88213",
      items: [{ orderItemId: I1, quantity: 1 }],
    });
    expect(onRefunded).toHaveBeenCalledWith(REFUNDED);
    expect(screen.queryByRole("button", { name: "Save refund" })).toBeNull();
  });

  it("offers only the items that can still come back, up to how many", async () => {
    const order: Order = {
      ...REFUNDED,
      items: [{ ...DELIVERED.items[0]!, returnedQuantity: 3 }, DELIVERED.items[1]!],
    };
    renderSection(order);

    await userEvent.click(screen.getByRole("button", { name: "Record a refund" }));

    expect(screen.queryByRole("checkbox", { name: "Gold Bangle came back" })).toBeNull();
    await userEvent.click(screen.getByRole("checkbox", { name: "Steel Pot came back" }));
    expect(screen.getByLabelText("How many Steel Pot came back")).toHaveAttribute("max", "1");
  });

  it("explains what's wrong without sending anything", async () => {
    mockFetchRoutes({});
    renderSection(DELIVERED);
    const user = userEvent.setup();

    await user.click(screen.getByRole("button", { name: "Record a refund" }));
    await user.type(screen.getByLabelText(/^Amount/), "0");
    await user.click(screen.getByRole("button", { name: "Save refund" }));

    expect(screen.getByText("Enter an amount above zero")).toBeInTheDocument();
    expect(vi.mocked(fetch)).not.toHaveBeenCalled();
  });

  it("shows the API's reason when the refund is refused, keeping the form", async () => {
    mockFetchRoutes({
      "POST /orders/o1/refunds": () =>
        jsonResponse(
          { error: { code: "CONFLICT", message: "That's more than the Rs 4,750 left to refund" } },
          409,
        ),
    });
    renderSection(DELIVERED);
    const user = userEvent.setup();

    await user.click(screen.getByRole("button", { name: "Record a refund" }));
    await user.type(screen.getByLabelText(/^Amount/), "9999");
    await user.click(screen.getByRole("button", { name: "Save refund" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "That's more than the Rs 4,750 left to refund",
    );
    expect(screen.getByRole("button", { name: "Save refund" })).toBeInTheDocument();
  });

  it("can be cancelled", async () => {
    renderSection(DELIVERED);

    await userEvent.click(screen.getByRole("button", { name: "Record a refund" }));
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));

    expect(screen.queryByRole("button", { name: "Save refund" })).toBeNull();
  });

  it("can't record more once everything's been refunded", () => {
    renderSection({ ...REFUNDED, refundedTotal: "4750.00" });

    expect(screen.getByRole("region", { name: "Refunds" })).toHaveTextContent(
      "Refunded 4750.00 of 4750.00 PKR.",
    );
    expect(screen.queryByRole("button", { name: "Record a refund" })).toBeNull();
  });
});
