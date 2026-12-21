import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { jsonResponse, mockFetchRoutes } from "../test/mock-fetch";
import { ProductsListPage } from "./ProductsListPage";

const PRODUCT = {
  id: "p1",
  name: "Classic Tee",
  slug: "classic-tee",
  sku: "TSHIRT-001",
  price: "24.99",
  salePrice: null,
  status: "ACTIVE",
  inventory: { quantityAvailable: 10, quantityReserved: 0, version: 0 },
  images: [] as unknown[],
};

function image(overrides: Record<string, unknown>) {
  return { id: "i1", altText: null, position: 0, isPrimary: false, variantId: null, ...overrides };
}

const ARCHIVED_PRODUCT = { ...PRODUCT, status: "ARCHIVED" };

function renderPage(path = "/products") {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <ProductsListPage />
    </MemoryRouter>,
  );
}

/** The list endpoint's answer, and the query each request asked for. */
function mockList(items: unknown[]) {
  const queries: URLSearchParams[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn((input: RequestInfo | URL) => {
      const url = new URL(String(input));
      queries.push(url.searchParams);
      return Promise.resolve(
        jsonResponse({ data: { items, total: items.length, page: 1, pageSize: 20 } }),
      );
    }),
  );
  return queries;
}

describe("ProductsListPage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("shows each product's primary photo in an Image column", async () => {
    const primaryUrl = "http://localhost:7070/kiranabar-images/images/tee-front.jpg";
    mockFetchRoutes({
      "GET /products": () =>
        jsonResponse({
          data: {
            items: [
              {
                ...PRODUCT,
                id: "p2",
                name: "Hoodie",
                images: [
                  image({
                    id: "i1",
                    url: "http://localhost:7070/kiranabar-images/images/back.jpg",
                  }),
                  image({ id: "i2", url: primaryUrl, isPrimary: true, position: 1 }),
                ],
              },
              PRODUCT,
            ],
            total: 2,
            page: 1,
            pageSize: 20,
          },
        }),
    });

    renderPage();

    expect(await screen.findByRole("columnheader", { name: "Image" })).toBeInTheDocument();
    const [, hoodieRow, teeRow] = screen.getAllByRole("row");
    expect(within(hoodieRow!).getByRole("img", { name: "Hoodie" })).toHaveAttribute(
      "src",
      primaryUrl,
    );
    expect(within(teeRow!).queryByRole("img")).not.toBeInTheDocument();
    expect(within(teeRow!).getByText("No image")).toBeInTheDocument();
  });

  it("renders the fetched products", async () => {
    mockFetchRoutes({
      "GET /products": () =>
        jsonResponse({ data: { items: [PRODUCT], total: 1, page: 1, pageSize: 20 } }),
    });

    renderPage();

    expect(await screen.findByText("Classic Tee")).toBeInTheDocument();
    // The SKU lives on the product's own page; the list leaves it out.
    expect(screen.queryByRole("columnheader", { name: "SKU" })).not.toBeInTheDocument();
    expect(screen.queryByText("TSHIRT-001")).not.toBeInTheDocument();
  });

  it("shows an empty state when there are no products", async () => {
    mockFetchRoutes({
      "GET /products": () => jsonResponse({ data: { items: [], total: 0, page: 1, pageSize: 20 } }),
    });

    renderPage();

    expect(await screen.findByText("No products found.")).toBeInTheDocument();
  });

  it("shows a flash message passed via router state after a redirect", async () => {
    mockFetchRoutes({
      "GET /products": () => jsonResponse({ data: { items: [], total: 0, page: 1, pageSize: 20 } }),
    });

    render(
      <MemoryRouter
        initialEntries={[
          { pathname: "/products", state: { message: 'Product "Classic Tee" created.' } },
        ]}
      >
        <ProductsListPage />
      </MemoryRouter>,
    );

    expect(await screen.findByText('Product "Classic Tee" created.')).toBeInTheDocument();
  });

  it("archives a product, refetches the list, and shows a success toast", async () => {
    mockFetchRoutes({
      "GET /products": () =>
        jsonResponse({ data: { items: [PRODUCT], total: 1, page: 1, pageSize: 20 } }),
      "DELETE /products/p1": () => jsonResponse({ data: ARCHIVED_PRODUCT }),
    });

    renderPage();
    const user = userEvent.setup();

    await screen.findByText("Classic Tee");
    await user.click(screen.getByRole("button", { name: "Archive" }));

    await waitFor(() => {
      const fetchMock = vi.mocked(fetch);
      expect(
        fetchMock.mock.calls.some(
          ([, init]) => (init as RequestInit | undefined)?.method === "DELETE",
        ),
      ).toBe(true);
    });

    expect(await screen.findByText('Product "Classic Tee" archived.')).toBeInTheDocument();
  });

  it("only offers Delete for an already-archived product, not an active one", async () => {
    mockFetchRoutes({
      "GET /products": () =>
        jsonResponse({ data: { items: [PRODUCT], total: 1, page: 1, pageSize: 20 } }),
    });

    renderPage();

    await screen.findByText("Classic Tee");
    expect(screen.getByRole("button", { name: "Archive" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Delete" })).not.toBeInTheDocument();
  });

  it("uses small buttons for each row's Archive and Delete", async () => {
    mockFetchRoutes({
      "GET /products": () =>
        jsonResponse({
          data: {
            items: [PRODUCT, { ...ARCHIVED_PRODUCT, id: "p2", name: "Old Tee" }],
            total: 2,
            page: 1,
            pageSize: 20,
          },
        }),
    });

    renderPage();

    await screen.findByText("Classic Tee");
    expect(screen.getByRole("button", { name: "Archive" })).toHaveClass("text-xs");
    expect(screen.getByRole("button", { name: "Delete" })).toHaveClass("text-xs");
  });

  it("asks for confirmation and permanently deletes an archived product", async () => {
    const confirmSpy = vi.spyOn(window, "confirm").mockReturnValue(true);
    mockFetchRoutes({
      "GET /products": () =>
        jsonResponse({ data: { items: [ARCHIVED_PRODUCT], total: 1, page: 1, pageSize: 20 } }),
      "DELETE /products/p1/permanent": () => jsonResponse({ data: { success: true } }),
    });

    renderPage();
    const user = userEvent.setup();

    await screen.findByText("Classic Tee");
    await user.click(screen.getByRole("button", { name: "Delete" }));

    expect(confirmSpy).toHaveBeenCalled();
    await waitFor(() => {
      const fetchMock = vi.mocked(fetch);
      expect(
        fetchMock.mock.calls.some(([url]) => (url as string).toString().includes("/permanent")),
      ).toBe(true);
    });

    expect(await screen.findByText('Product "Classic Tee" deleted.')).toBeInTheDocument();
    confirmSpy.mockRestore();
  });

  it("does not delete when the confirmation is declined", async () => {
    const confirmSpy = vi.spyOn(window, "confirm").mockReturnValue(false);
    mockFetchRoutes({
      "GET /products": () =>
        jsonResponse({ data: { items: [ARCHIVED_PRODUCT], total: 1, page: 1, pageSize: 20 } }),
    });

    renderPage();
    const user = userEvent.setup();

    await screen.findByText("Classic Tee");
    await user.click(screen.getByRole("button", { name: "Delete" }));

    expect(confirmSpy).toHaveBeenCalled();
    const fetchMock = vi.mocked(fetch);
    expect(
      fetchMock.mock.calls.some(([url]) => (url as string).toString().includes("/permanent")),
    ).toBe(false);
    confirmSpy.mockRestore();
  });

  it("flags stock that's running low or sold out, counted the way the store sells it", async () => {
    mockList([
      { ...PRODUCT, id: "a", name: "Gold Bangle", stock: { available: 2, level: "LOW" } },
      { ...PRODUCT, id: "b", name: "Hoodie", stock: { available: 0, level: "OUT" } },
      { ...PRODUCT, id: "c", name: "Steel Pot", stock: { available: 40, level: "OK" } },
    ]);

    renderPage();

    const row = async (name: string) =>
      (await screen.findByRole("link", { name })).closest("tr") as HTMLElement;
    expect(within(await row("Gold Bangle")).getByText("Low stock")).toBeInTheDocument();
    expect(await row("Gold Bangle")).toHaveTextContent("2");
    expect(within(await row("Hoodie")).getByText("Sold out")).toBeInTheDocument();
    const plenty = await row("Steel Pot");
    expect(plenty).toHaveTextContent("40");
    expect(within(plenty).queryByText(/Low stock|Sold out/)).toBeNull();
  });

  it("narrows the list to what's running low", async () => {
    const queries = mockList([PRODUCT]);
    renderPage();
    await screen.findByRole("link", { name: "Classic Tee" });

    await userEvent.selectOptions(screen.getByLabelText("Stock"), "Running low");

    await waitFor(() => expect(queries.at(-1)?.get("stock")).toBe("low"));
  });

  it("opens already narrowed to what's running low from a link (e.g. the warning email)", async () => {
    const queries = mockList([PRODUCT]);

    renderPage("/products?stock=low");

    await screen.findByRole("link", { name: "Classic Tee" });
    expect(screen.getByLabelText("Stock")).toHaveValue("low");
    expect(queries[0]?.get("stock")).toBe("low");
  });

  it("names each value after its column, for the cards a phone shows instead of the table", async () => {
    mockFetchRoutes({
      "GET /products": () =>
        jsonResponse({ data: { items: [PRODUCT], total: 1, page: 1, pageSize: 20 } }),
    });

    renderPage();

    const row = (await screen.findByText("Classic Tee")).closest("tr")!;
    expect(row).toHaveAttribute("data-card");
    // The photo and the name lead the card; the buttons end it, both unlabelled.
    expect(
      within(row)
        .getAllByRole("cell")
        .map((cell) => cell.getAttribute("data-label")),
    ).toEqual([null, null, "Price", "Status", "Stock", null]);
  });
});
