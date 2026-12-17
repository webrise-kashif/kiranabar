import { mountSuspended } from "@nuxt/test-utils/runtime";
import { flushPromises } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import { clearNuxtData, useRouter } from "#imports";
import { jsonResponse, mockFetchRoutes, requestedUrls } from "../../test/mock-fetch";
import CatalogPage from "./index.vue";

function product(overrides: Record<string, unknown> = {}) {
  return {
    id: "p1",
    name: "Classic Tee",
    slug: "classic-tee",
    description: null,
    sku: "TSHIRT-001",
    price: "24.99",
    salePrice: null,
    currency: "USD",
    status: "ACTIVE",
    collectionId: null,
    collection: null,
    images: [],
    inventory: { quantityAvailable: 10, quantityReserved: 0, version: 0 },
    variants: [],
    rating: { average: null, count: 0 },
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

function page(items: unknown[], overrides: Record<string, unknown> = {}) {
  return { data: { items, total: items.length, page: 1, pageSize: 12, ...overrides } };
}

const NO_COLLECTIONS = () => jsonResponse(page([]));

describe("Catalog page", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    // useAsyncData caches by key across mounts within the test Nuxt app.
    clearNuxtData();
  });

  it("lists products with their price, showing a sale price next to the struck-through original", async () => {
    mockFetchRoutes({
      "/collections": NO_COLLECTIONS,
      "/products": () =>
        jsonResponse(
          page([
            product(),
            product({
              id: "p2",
              name: "Hoodie",
              slug: "hoodie",
              price: "59.00",
              salePrice: "45.00",
              images: [
                {
                  id: "i1",
                  url: "https://cdn.example.com/hoodie.jpg",
                  altText: "Grey hoodie",
                  position: 0,
                  isPrimary: true,
                  variantId: null,
                },
              ],
            }),
          ]),
        ),
    });

    const wrapper = await mountSuspended(CatalogPage);
    await flushPromises();

    const cards = wrapper.findAll("article");
    expect(cards).toHaveLength(2);

    expect(cards[0]!.find("h2").text()).toBe("Classic Tee");
    expect(cards[0]!.text()).toContain("$24.99");

    expect(cards[1]!.find("h2").text()).toBe("Hoodie");
    expect(cards[1]!.text()).toContain("$45.00");
    expect(cards[1]!.find("s").text()).toBe("$59.00");
    expect(cards[1]!.find("img").attributes()).toMatchObject({
      src: "https://cdn.example.com/hoodie.jpg",
      alt: "Grey hoodie",
    });
  });

  it("shows a message when there are no products", async () => {
    mockFetchRoutes({ "/collections": NO_COLLECTIONS, "/products": () => jsonResponse(page([])) });

    const wrapper = await mountSuspended(CatalogPage);
    await flushPromises();

    expect(wrapper.findAll("article")).toHaveLength(0);
    expect(wrapper.text()).toContain("No products found.");
  });

  it("shows an alert instead of a blank page when the catalog can't be loaded", async () => {
    mockFetchRoutes({
      "/collections": NO_COLLECTIONS,
      "/products": () =>
        jsonResponse(
          { error: { code: "INTERNAL_SERVER_ERROR", message: "Internal server error" } },
          500,
        ),
    });

    const wrapper = await mountSuspended(CatalogPage);
    await flushPromises();

    expect(wrapper.find("[role=alert]").text()).toContain("couldn't load the catalog");
    expect(wrapper.text()).not.toContain("No products found.");
  });

  it("searches products by name", async () => {
    const fetchMock = mockFetchRoutes({
      "/collections": NO_COLLECTIONS,
      "/products": (url) =>
        jsonResponse(
          page(
            url.searchParams.get("search") === "hood"
              ? [product({ id: "p2", name: "Hoodie", slug: "hoodie" })]
              : [product(), product({ id: "p2", name: "Hoodie", slug: "hoodie" })],
          ),
        ),
    });

    const wrapper = await mountSuspended(CatalogPage);
    await flushPromises();

    await wrapper.find("input[type=search]").setValue("hood");
    await wrapper.find("form[role=search]").trigger("submit");
    await flushPromises();

    // In the address, so the results can be shared and survive a reload.
    await vi.waitFor(() => expect(useRouter().currentRoute.value.query).toEqual({ q: "hood" }));
    await flushPromises();
    expect(requestedUrls(fetchMock, "/products").at(-1)?.searchParams.get("search")).toBe("hood");
    expect(wrapper.findAll("article h2").map((heading) => heading.text())).toEqual(["Hoodie"]);
  });

  it("starts from a search in the address (?q=)", async () => {
    const fetchMock = mockFetchRoutes({
      "/collections": NO_COLLECTIONS,
      "/products": () => jsonResponse(page([product({ name: "Hoodie" })])),
    });

    const wrapper = await mountSuspended(CatalogPage, { route: "/products?q=hood" });
    await flushPromises();

    expect((wrapper.find("input[type=search]").element as HTMLInputElement).value).toBe("hood");
    expect(requestedUrls(fetchMock, "/products")[0]?.searchParams.get("search")).toBe("hood");
  });

  it("starts a new search from the first page, keeping the other filters", async () => {
    mockFetchRoutes({
      "/collections": NO_COLLECTIONS,
      "/products": () => jsonResponse(page([product()], { total: 30 })),
    });
    const wrapper = await mountSuspended(CatalogPage, { route: "/products?filter=sale&page=2" });
    await flushPromises();

    await wrapper.find("input[type=search]").setValue("hood");
    await wrapper.find("form[role=search]").trigger("submit");
    await flushPromises();

    await vi.waitFor(() =>
      expect(useRouter().currentRoute.value.query).toEqual({ filter: "sale", q: "hood" }),
    );
  });

  it("filters products by collection", async () => {
    const shirts = {
      id: "c1",
      name: "Shirts",
      slug: "shirts",
      description: null,
      status: "ACTIVE",
      parentId: null,
    };
    const fetchMock = mockFetchRoutes({
      "/collections": () => jsonResponse(page([shirts])),
      "/products": (url) =>
        jsonResponse(
          page(
            url.searchParams.get("collectionId") === "c1"
              ? [product()]
              : [product(), product({ id: "p2", name: "Hoodie", slug: "hoodie" })],
          ),
        ),
    });

    const wrapper = await mountSuspended(CatalogPage);
    await flushPromises();

    const select = wrapper.find("select");
    expect(select.findAll("option").map((option) => option.text())).toEqual([
      "All collections",
      "Shirts",
    ]);

    await select.setValue("c1");
    await flushPromises();

    await vi.waitFor(() =>
      expect(useRouter().currentRoute.value.query).toEqual({ collection: "c1" }),
    );
    await flushPromises();
    expect(requestedUrls(fetchMock, "/products").at(-1)?.searchParams.get("collectionId")).toBe(
      "c1",
    );
    expect(wrapper.findAll("article h2").map((heading) => heading.text())).toEqual(["Classic Tee"]);
  });

  it("pages with plain links search engines can follow, starting from ?page=", async () => {
    const fetchMock = mockFetchRoutes({
      "/collections": NO_COLLECTIONS,
      "/products": (url) => {
        const current = Number(url.searchParams.get("page"));
        return jsonResponse(
          page([product({ id: `p${current}`, name: `Product on page ${current}` })], {
            total: 30,
            page: current,
          }),
        );
      },
    });

    const first = await mountSuspended(CatalogPage, { route: "/products" });
    await flushPromises();
    const firstNav = first.get("nav[aria-label=Pagination]");
    expect(firstNav.text()).toContain("Page 1 of 3");
    expect(firstNav.find("a[rel=prev]").exists()).toBe(false);
    expect(firstNav.get("a[rel=next]").attributes("href")).toBe("/products?page=2");

    clearNuxtData();
    const second = await mountSuspended(CatalogPage, { route: "/products?page=2" });
    await flushPromises();
    expect(requestedUrls(fetchMock, "/products").at(-1)?.searchParams.get("page")).toBe("2");
    expect(second.find("article h2").text()).toBe("Product on page 2");
    const secondNav = second.get("nav[aria-label=Pagination]");
    expect(secondNav.text()).toContain("Page 2 of 3");
    expect(secondNav.get("a[rel=prev]").attributes("href")).toBe("/products");
    expect(secondNav.get("a[rel=next]").attributes("href")).toBe("/products?page=3");
  });

  it("keeps the filters in the page links", async () => {
    mockFetchRoutes({
      "/collections": NO_COLLECTIONS,
      "/products": () => jsonResponse(page([product()], { total: 30, page: 2 })),
    });

    const wrapper = await mountSuspended(CatalogPage, { route: "/products?filter=sale&page=2" });
    await flushPromises();

    const nav = wrapper.get("nav[aria-label=Pagination]");
    expect(nav.get("a[rel=prev]").attributes("href")).toBe("/products?filter=sale");
    expect(nav.get("a[rel=next]").attributes("href")).toBe("/products?filter=sale&page=3");
  });

  it("hides pagination when everything fits on one page", async () => {
    mockFetchRoutes({
      "/collections": NO_COLLECTIONS,
      "/products": () => jsonResponse(page([product()])),
    });

    const wrapper = await mountSuspended(CatalogPage);
    await flushPromises();

    expect(wrapper.find("nav[aria-label=Pagination]").exists()).toBe(false);
  });

  it("links each product card to its detail page", async () => {
    mockFetchRoutes({
      "/collections": NO_COLLECTIONS,
      "/products": () =>
        jsonResponse(page([product(), product({ id: "p2", name: "Hoodie", slug: "hoodie" })])),
    });

    const wrapper = await mountSuspended(CatalogPage);
    await flushPromises();

    expect(wrapper.findAll("article").map((card) => card.find("a").attributes("href"))).toEqual([
      "/products/classic-tee",
      "/products/hoodie",
    ]);
  });

  // What a product card's collection link does while the catalog is open: the
  // same page, a new ?collection=. (Clicking a link doesn't navigate in this
  // test environment, so the test navigates; the card tests check the href.)
  it("follows a change of ?collection= while the catalog is open", async () => {
    const shirts = {
      id: "c1",
      name: "Shirts",
      slug: "shirts",
      description: null,
      status: "ACTIVE",
      parentId: null,
    };
    const fetchMock = mockFetchRoutes({
      "/collections": () => jsonResponse(page([shirts])),
      "/products": () =>
        jsonResponse(
          page([
            product({
              collectionId: "c1",
              collection: { id: "c1", name: "Shirts", slug: "shirts" },
            }),
          ]),
        ),
    });

    const wrapper = await mountSuspended(CatalogPage, { route: "/products" });
    await flushPromises();

    await useRouter().push("/products?collection=c1");
    await flushPromises();

    expect(requestedUrls(fetchMock, "/products").at(-1)?.searchParams.get("collectionId")).toBe(
      "c1",
    );
    expect((wrapper.find("select").element as HTMLSelectElement).value).toBe("c1");
  });

  it("starts filtered to the collection in the URL (?collection=), as the landing page links", async () => {
    const shirts = {
      id: "c1",
      name: "Shirts",
      slug: "shirts",
      description: null,
      status: "ACTIVE",
      parentId: null,
    };
    const fetchMock = mockFetchRoutes({
      "/collections": () => jsonResponse(page([shirts])),
      "/products": () => jsonResponse(page([product()])),
    });

    const wrapper = await mountSuspended(CatalogPage, { route: "/products?collection=c1" });
    await flushPromises();

    expect(requestedUrls(fetchMock, "/products")[0]?.searchParams.get("collectionId")).toBe("c1");
    expect((wrapper.find("select").element as HTMLSelectElement).value).toBe("c1");
  });

  describe("the header's New arrivals and Clearance sale views", () => {
    it.each([
      ["/products?filter=new", "New arrivals", "newArrivals"],
      ["/products?filter=sale", "Clearance sale", "onSale"],
    ])("%s asks the API for its products and is titled %s", async (route, title, param) => {
      const fetchMock = mockFetchRoutes({
        "/collections": NO_COLLECTIONS,
        "/products": () => jsonResponse(page([product()])),
      });

      const wrapper = await mountSuspended(CatalogPage, { route });
      await flushPromises();

      expect(wrapper.find("h1").text()).toBe(title);
      expect(requestedUrls(fetchMock, "/products")[0]?.searchParams.get(param)).toBe("true");
    });

    it("is titled Products, unfiltered, without a view", async () => {
      const fetchMock = mockFetchRoutes({
        "/collections": NO_COLLECTIONS,
        "/products": () => jsonResponse(page([product()])),
      });

      const wrapper = await mountSuspended(CatalogPage, { route: "/products" });
      await flushPromises();

      expect(wrapper.find("h1").text()).toBe("Products");
      const params = requestedUrls(fetchMock, "/products")[0]?.searchParams;
      expect(params?.has("onSale")).toBe(false);
      expect(params?.has("newArrivals")).toBe(false);
    });

    it("says so when nothing is on sale", async () => {
      mockFetchRoutes({
        "/collections": NO_COLLECTIONS,
        "/products": () => jsonResponse(page([])),
      });

      const wrapper = await mountSuspended(CatalogPage, { route: "/products?filter=sale" });
      await flushPromises();

      expect(wrapper.text()).toContain("Nothing is on sale right now.");
    });

    it("switches view when the header link changes ?filter= on the open page", async () => {
      const fetchMock = mockFetchRoutes({
        "/collections": NO_COLLECTIONS,
        "/products": () => jsonResponse(page([product()])),
      });
      const wrapper = await mountSuspended(CatalogPage, { route: "/products?filter=new" });
      await flushPromises();

      await useRouter().push("/products?filter=sale");
      await flushPromises();

      expect(wrapper.find("h1").text()).toBe("Clearance sale");
      const last = requestedUrls(fetchMock, "/products").at(-1)?.searchParams;
      expect(last?.get("onSale")).toBe("true");
      expect(last?.has("newArrivals")).toBe(false);
    });
  });
});
