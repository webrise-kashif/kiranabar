import { mountSuspended } from "@nuxt/test-utils/runtime";
import { flushPromises } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import { clearNuxtData } from "#imports";
import { jsonResponse, mockFetchRoutes } from "../test/mock-fetch";
import WishlistPage from "./wishlist.vue";

function product(overrides: Record<string, unknown> = {}) {
  return {
    id: "p1",
    name: "Flower Bracelet",
    slug: "flower-bracelet",
    description: null,
    sku: "FB-1",
    price: "1500.00",
    salePrice: "1200.00",
    currency: "PKR",
    status: "ACTIVE",
    collectionId: null,
    collection: null,
    images: [
      {
        id: "i1",
        url: "http://localhost:7070/kiranabar-images/images/fb.jpg",
        altText: null,
        position: 0,
        isPrimary: true,
        variantId: null,
      },
    ],
    inventory: { quantityAvailable: 4, quantityReserved: 0, version: 0 },
    variants: [],
    rating: { average: null, count: 0 },
    createdAt: "2026-12-01T00:00:00.000Z",
    updatedAt: "2026-12-01T00:00:00.000Z",
    ...overrides,
  };
}

const saved = (...products: ReturnType<typeof product>[]) => ({
  data: {
    items: products.map((entry) => ({ product: entry, addedAt: "2026-12-15T10:00:00.000Z" })),
  },
});

async function mountWishlist() {
  const wrapper = await mountSuspended(WishlistPage, { route: "/wishlist" });
  await flushPromises();
  return wrapper;
}

describe("Wishlist page", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    clearNuxtData();
  });

  it("lists saved products, each linking to its page with its price", async () => {
    mockFetchRoutes({
      "/wishlist": () =>
        jsonResponse(
          saved(product(), product({ id: "p2", name: "Pearl Anklet", slug: "pearl-anklet" })),
        ),
    });

    const wrapper = await mountWishlist();

    expect(wrapper.find("h1").text()).toBe("My wishlist");
    const rows = wrapper.findAll("[data-wishlist-item]");
    expect(rows).toHaveLength(2);
    // The photo links there too (for the pointer); the name is the link with text.
    const links = rows[0]!.findAll("a[href='/products/flower-bracelet']");
    expect(links.map((link) => link.text())).toContain("Flower Bracelet");
    expect(rows[0]!.find("img").attributes("src")).toBe(
      "http://localhost:7070/kiranabar-images/images/fb.jpg",
    );
    expect(rows[0]!.find("img").attributes()).toMatchObject({
      loading: "lazy",
      decoding: "async",
      width: "80",
      height: "80",
    });
    expect(rows[0]!.text()).toContain("Rs 1,200");
  });

  it("removes a product from the wishlist", async () => {
    let removedPath = "";
    mockFetchRoutes({
      "/wishlist/items/p1": (url) => {
        removedPath = url.pathname;
        return jsonResponse({ data: { items: [] } });
      },
      "/wishlist": () => jsonResponse(saved(product())),
    });
    const wrapper = await mountWishlist();

    await wrapper.find("[data-wishlist-item] button").trigger("click");
    await flushPromises();

    expect(removedPath).toMatch(/\/wishlist\/items\/p1$/);
    expect(wrapper.findAll("[data-wishlist-item]")).toHaveLength(0);
    expect(wrapper.text()).toContain("Your wishlist is empty.");
  });

  it("says so when nothing is saved, with a way back to the shop", async () => {
    mockFetchRoutes({ "/wishlist": () => jsonResponse({ data: { items: [] } }) });

    const wrapper = await mountWishlist();

    expect(wrapper.text()).toContain("Your wishlist is empty.");
    expect(wrapper.find("a[href='/products']").exists()).toBe(true);
  });
});
