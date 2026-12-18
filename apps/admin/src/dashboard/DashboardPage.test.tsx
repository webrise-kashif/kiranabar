import type { DashboardSummary } from "@kiranabar/types";
import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { jsonResponse, mockFetchRoutes } from "../test/mock-fetch";
import { DashboardPage } from "./DashboardPage";

const SUMMARY: DashboardSummary = {
  orders: { toConfirm: 3, toShip: 2, outForDelivery: 4 },
  lowStock: {
    threshold: 5,
    count: 2,
    items: [
      {
        productId: "p-hoodie",
        productName: "Hoodie",
        variant: "Color: Red · Size: M",
        sku: "HOODIE-RED-M",
        quantityAvailable: 0,
      },
      {
        productId: "p-bangle",
        productName: "Gold Bangle",
        variant: null,
        sku: "BANGLE-1",
        quantityAvailable: 2,
      },
    ],
  },
  reviews: { lastSevenDays: 6 },
};

function renderDashboard(summary: DashboardSummary | null = SUMMARY) {
  mockFetchRoutes({
    "GET /dashboard": () =>
      summary
        ? jsonResponse({ data: summary })
        : jsonResponse({ error: { code: "INTERNAL", message: "Couldn't load" } }, 500),
  });
  render(
    <MemoryRouter>
      <DashboardPage />
    </MemoryRouter>,
  );
}

describe("DashboardPage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("shows what needs attention, each opening the list it counts", async () => {
    renderDashboard();

    const todo = await screen.findByRole("region", { name: "Needs attention" });
    const cards = within(todo)
      .getAllByRole("link")
      .map((card) => [card.textContent, card.getAttribute("href")]);
    expect(cards).toEqual([
      [expect.stringMatching(/^3\s*To confirm/), "/orders?status=PLACED"],
      [expect.stringMatching(/^2\s*To ship/), "/orders?status=CONFIRMED"],
      [expect.stringMatching(/^4\s*Out for delivery/), "/orders?status=SHIPPED"],
      [expect.stringMatching(/^6\s*New reviews this week/), "/reviews"],
    ]);
  });

  it("lists what's running low, lowest first, each opening its product", async () => {
    renderDashboard();

    const low = await screen.findByRole("region", { name: "Running low" });
    expect(low).toHaveTextContent("5 or fewer left");
    const items = within(low).getAllByRole("listitem");
    expect(items[0]).toHaveTextContent("Hoodie");
    expect(items[0]).toHaveTextContent("Color: Red · Size: M");
    expect(items[0]).toHaveTextContent("Sold out");
    expect(items[1]).toHaveTextContent("Gold Bangle");
    expect(items[1]).toHaveTextContent("2 left");
    expect(within(items[1]!).getByRole("link")).toHaveAttribute("href", "/products/p-bangle");
    expect(within(low).getByRole("link", { name: "See all running low" })).toHaveAttribute(
      "href",
      "/products?stock=low",
    );
  });

  it("says how many more are running low than it lists", async () => {
    renderDashboard({ ...SUMMARY, lowStock: { ...SUMMARY.lowStock, count: 11 } });

    expect(await screen.findByText("And 9 more running low.")).toBeInTheDocument();
  });

  it("says so when nothing is running low", async () => {
    renderDashboard({ ...SUMMARY, lowStock: { threshold: 5, count: 0, items: [] } });

    const low = await screen.findByRole("region", { name: "Running low" });
    expect(low).toHaveTextContent("Nothing is running low.");
  });

  it("still offers the sections when the summary can't load", async () => {
    renderDashboard(null);

    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn't load");
    expect(screen.getByRole("link", { name: /Products/ })).toHaveAttribute("href", "/products");
    expect(screen.getByRole("link", { name: /Orders/ })).toHaveAttribute("href", "/orders");
  });
});
