import type { Collection, PaginatedResult, Product } from "@kiranabar/types";
import { mountSuspended } from "@nuxt/test-utils/runtime";
import { flushPromises } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import { clearNuxtData } from "#imports";
import { jsonResponse, mockFetchRoutes, requestedUrls } from "../../test/mock-fetch";
import CollectionPage from "./[slug].vue";

function collection(overrides: Partial<Collection> = {}): Collection {
  return {
    id: "c1",
    name: "Kitchen",
    slug: "kitchen",
    description: "Everything for cooking and serving.",
    status: "ACTIVE",
    parentId: null,
    imageUrl: null,
    createdAt: "2026-12-01T00:00:00.000Z",
    updatedAt: "2026-12-01T00:00:00.000Z",
    ...overrides,
  };
}

function product(id: string, name: string): Product {
  return {
    id,
    name,
    slug: name.toLowerCase().replaceAll(" ", "-"),
    description: null,
    sku: id.toUpperCase(),
    price: "1200.00",
    salePrice: null,
    currency: "PKR",
    status: "ACTIVE",
    collectionId: "c1",
    collection: { id: "c1", name: "Kitchen", slug: "kitchen" },
    videoUrl: null,
    images: [],
    inventory: { quantityAvailable: 5, quantityReserved: 0, version: 0 },
    variants: [],
    rating: { average: null, count: 0 },
    createdAt: "2026-12-01T00:00:00.000Z",
    updatedAt: "2026-12-01T00:00:00.000Z",
  };
}

function page<T>(items: T[], total = items.length, pageSize = 24): { data: PaginatedResult<T> } {
  return { data: { items, total, page: 1, pageSize } };
}

async function mountCollection(path = "/collections/kitchen") {
  const wrapper = await mountSuspended(CollectionPage, { route: path });
  await flushPromises();
  return wrapper;
}

describe("Collection page", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    clearNuxtData();
  });

  it("introduces the collection, with a trail back to the shop", async () => {
    mockFetchRoutes({
      "/collections/kitchen": () => jsonResponse({ data: collection() }),
      "/collections": () => jsonResponse(page([])),
      "/products": () => jsonResponse(page([])),
    });

    const wrapper = await mountCollection();

    expect(wrapper.find("h1").text()).toBe("Kitchen");
    expect(wrapper.get("[data-collection-intro]").text()).toBe(
      "Everything for cooking and serving.",
    );
    const trail = wrapper.get("nav[aria-label=Breadcrumb]");
    expect(trail.findAll("a").map((link) => [link.text(), link.attributes("href")])).toEqual([
      ["Home", "/"],
      ["Collections", "/collections"],
    ]);
    expect(trail.get("[aria-current=page]").text()).toBe("Kitchen");
  });

  it("lists the collection's products", async () => {
    const fetchMock = mockFetchRoutes({
      "/collections/kitchen": () => jsonResponse({ data: collection() }),
      "/collections": () => jsonResponse(page([])),
      "/products": () =>
        jsonResponse(page([product("p1", "Steel Pot"), product("p2", "Serving Tray")])),
    });

    const wrapper = await mountCollection();

    const query = requestedUrls(fetchMock, "/products")[0]?.searchParams;
    expect(query?.get("collectionId")).toBe("c1");
    expect(query?.get("page")).toBe("1");
    expect(query?.get("pageSize")).toBe("24");
    expect(wrapper.findAll("article h2").map((title) => title.text())).toEqual([
      "Steel Pot",
      "Serving Tray",
    ]);
  });

  it("shows its subcollections as tiles", async () => {
    mockFetchRoutes({
      "/collections/kitchen": () => jsonResponse({ data: collection() }),
      "/collections": () =>
        jsonResponse(
          page([
            collection(),
            collection({ id: "c2", name: "Cookware", slug: "cookware", parentId: "c1" }),
            collection({ id: "c3", name: "Bath", slug: "bath" }),
          ]),
        ),
      "/products": () => jsonResponse(page([])),
    });

    const wrapper = await mountCollection();

    const tiles = wrapper.findAll("[data-collection-tile]");
    expect(tiles.map((tile) => [tile.text(), tile.attributes("href")])).toEqual([
      ["Cookware", "/collections/cookware"],
    ]);
  });

  it("says when the collection has no products yet", async () => {
    mockFetchRoutes({
      "/collections/kitchen": () => jsonResponse({ data: collection() }),
      "/collections": () => jsonResponse(page([])),
      "/products": () => jsonResponse(page([])),
    });

    const wrapper = await mountCollection();

    expect(wrapper.text()).toContain("No products in this collection yet.");
    expect(wrapper.get("a[data-all-products]").attributes("href")).toBe("/products");
  });

  it("pages with plain links search engines can follow", async () => {
    const fetchMock = mockFetchRoutes({
      "/collections/kitchen": () => jsonResponse({ data: collection() }),
      "/collections": () => jsonResponse(page([])),
      "/products": () => jsonResponse(page([product("p1", "Steel Pot")], 50)),
    });

    const first = await mountCollection();
    const firstNav = first.get("nav[aria-label=Pagination]");
    expect(firstNav.text()).toContain("Page 1 of 3");
    expect(firstNav.find("a[rel=prev]").exists()).toBe(false);
    expect(firstNav.get("a[rel=next]").attributes("href")).toBe("/collections/kitchen?page=2");

    clearNuxtData();
    const second = await mountCollection("/collections/kitchen?page=2");
    expect(requestedUrls(fetchMock, "/products").at(-1)?.searchParams.get("page")).toBe("2");
    const secondNav = second.get("nav[aria-label=Pagination]");
    expect(secondNav.text()).toContain("Page 2 of 3");
    expect(secondNav.get("a[rel=prev]").attributes("href")).toBe("/collections/kitchen");
    expect(secondNav.get("a[rel=next]").attributes("href")).toBe("/collections/kitchen?page=3");
  });

  it("has no pagination when everything fits on one page", async () => {
    mockFetchRoutes({
      "/collections/kitchen": () => jsonResponse({ data: collection() }),
      "/collections": () => jsonResponse(page([])),
      "/products": () => jsonResponse(page([product("p1", "Steel Pot")])),
    });

    const wrapper = await mountCollection();

    expect(wrapper.find("nav[aria-label=Pagination]").exists()).toBe(false);
  });

  it("says so for a collection that doesn't exist", async () => {
    mockFetchRoutes({
      "/collections/nope": () =>
        jsonResponse({ error: { code: "NOT_FOUND", message: "Collection not found" } }, 404),
    });

    const wrapper = await mountCollection("/collections/nope");

    expect(wrapper.find("h1").text()).toBe("Collection not found");
    expect(wrapper.get("a[href='/collections']").text()).toBe("See all collections");
  });
});
