import type { Order } from "@kiranabar/types";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { jsonResponse, mockFetchRoutes } from "../test/mock-fetch";
import { OrdersListPage } from "./OrdersListPage";

const ORDER: Order = {
  id: "o1",
  status: "PLACED",
  autoConfirmed: false,
  paymentMethod: "CASH_ON_DELIVERY",
  paymentStatus: "UNPAID",
  items: [],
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
    line1: "House 12",
    line2: null,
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

function renderPage() {
  return render(
    <MemoryRouter>
      <OrdersListPage />
    </MemoryRouter>,
  );
}

function requestedQueries(): URLSearchParams[] {
  return vi
    .mocked(fetch)
    .mock.calls.map(([url]) => new URL(String(url), "http://localhost").searchParams);
}

describe("OrdersListPage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("lists each order with its customer, status, payment and total", async () => {
    mockFetchRoutes({
      "GET /orders": () =>
        jsonResponse({ data: { items: [ORDER], total: 1, page: 1, pageSize: 20 } }),
    });

    renderPage();

    const row = (await screen.findByText("Ayesha Khan")).closest("tr")!;
    expect(within(row).getByText("Guest")).toBeInTheDocument();
    expect(within(row).getByText("+92 300 1234567 · Lahore")).toBeInTheDocument();
    expect(within(row).getByText("Placed")).toBeInTheDocument();
    expect(within(row).getByText("Unpaid")).toBeInTheDocument();
    expect(within(row).getByText("4750.00 PKR")).toBeInTheDocument();
    expect(within(row).getByRole("link", { name: "View" })).toHaveAttribute("href", "/orders/o1");
  });

  it("filters by status, e.g. the orders still waiting to be confirmed", async () => {
    mockFetchRoutes({
      "GET /orders": () =>
        jsonResponse({ data: { items: [ORDER], total: 1, page: 1, pageSize: 20 } }),
    });
    renderPage();
    const user = userEvent.setup();
    await screen.findByText("Ayesha Khan");

    const status = screen.getByLabelText("Status");
    expect(
      within(status)
        .getAllByRole("option")
        .map((option) => option.textContent),
    ).toEqual([
      "All",
      "Placed — to confirm",
      "Confirmed",
      "Shipped",
      "Delivered",
      "Cancelled",
      "Returned",
    ]);
    await user.selectOptions(status, "PLACED");

    await vi.waitFor(() => {
      expect(requestedQueries().some((query) => query.get("status") === "PLACED")).toBe(true);
    });
  });

  it("re-queries with a userId filter", async () => {
    mockFetchRoutes({
      "GET /orders": () =>
        jsonResponse({ data: { items: [ORDER], total: 1, page: 1, pageSize: 20 } }),
    });

    renderPage();
    const user = userEvent.setup();

    await screen.findByText("Ayesha Khan");
    await user.type(screen.getByLabelText("Customer user ID"), "user-1");

    await vi.waitFor(() => {
      expect(requestedQueries().some((query) => query.get("userId") === "user-1")).toBe(true);
    });
  });

  it("names each value after its column, for the cards a phone shows instead of the table", async () => {
    mockFetchRoutes({
      "GET /orders": () =>
        jsonResponse({ data: { items: [ORDER], total: 1, page: 1, pageSize: 20 } }),
    });

    renderPage();

    const row = (await screen.findByText("Ayesha Khan")).closest("tr")!;
    expect(row).toHaveAttribute("data-card");
    expect(
      within(row)
        .getAllByRole("cell")
        .map((cell) => cell.getAttribute("data-label")),
    ).toEqual(["Ordered", "Customer", "Status", "Payment", "Total", null]);
  });
});
