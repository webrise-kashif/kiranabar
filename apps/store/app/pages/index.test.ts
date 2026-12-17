import type { Collection, Product } from "@kiranabar/types";
import { mountSuspended } from "@nuxt/test-utils/runtime";
import { flushPromises } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import { clearNuxtData } from "#imports";
import { jsonResponse, mockFetchRoutes, requestedUrls } from "../test/mock-fetch";
import LandingPage from "./index.vue";

function collection(overrides: Partial<Collection> = {}): Collection {
  return {
    id: "c1",
    name: "Shirts",
    slug: "shirts",
    description: null,
    status: "ACTIVE",
    parentId: null,
    imageUrl: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

function product(overrides: Partial<Product> = {}): Product {
  return {
    id: "p1",
    name: "Classic Tee",
    slug: "classic-tee",
    description: null,
    sku: "TSHIRT-001",
    price: "25.00",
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

function page<T>(items: T[]) {
  return { data: { items, total: items.length, page: 1, pageSize: 100 } };
}

async function mountLanding() {
  const wrapper = await mountSuspended(LandingPage, { route: "/" });
  await flushPromises();
  return wrapper;
}

describe("Landing page", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    clearNuxtData();
  });

  it("opens with a hero that leads to the full catalog", async () => {
    mockFetchRoutes({
      "/collections": () => jsonResponse(page([])),
      "/products": () => jsonResponse(page([])),
    });

    const wrapper = await mountLanding();

    const hero = wrapper.find("[data-hero]");
    expect(hero.find("h1").text()).toBe("Everything you need, all in one place");
    expect(hero.find("a[href='/products']").text()).toBe("Shop all products");
    // The header logo already says Kiranabar -- no repeated label in the hero.
    expect(hero.text()).not.toMatch(/kiranabar/i);
  });

  it("shows the slideshow in place of the banner when there are live slides", async () => {
    mockFetchRoutes({
      "/slides": () =>
        jsonResponse({
          data: [
            {
              id: "s1",
              imageUrl: "https://cdn.example.com/s1.jpg",
              mobileImageUrl: null,
              heading: "Winter sale",
              text: null,
              buttonLabel: null,
              buttonUrl: null,
              position: 0,
              isActive: true,
              startsAt: null,
              endsAt: null,
              createdAt: "2026-12-01T00:00:00.000Z",
              updatedAt: "2026-12-01T00:00:00.000Z",
            },
          ],
        }),
      "/collections": () => jsonResponse(page([])),
      "/products": () => jsonResponse(page([])),
    });

    const wrapper = await mountLanding();

    expect(wrapper.find("[data-slideshow] h2").text()).toBe("Winter sale");
    expect(wrapper.find("[data-hero]").exists()).toBe(false);
  });

  it.each([
    ["there are no live slides", () => jsonResponse({ data: [] })],
    [
      "the slides can't be loaded",
      () =>
        jsonResponse(
          { error: { code: "INTERNAL_SERVER_ERROR", message: "Internal server error" } },
          500,
        ),
    ],
  ])("keeps the banner when %s", async (_case, slides) => {
    mockFetchRoutes({
      "/slides": slides,
      "/collections": () => jsonResponse(page([])),
      "/products": () => jsonResponse(page([])),
    });

    const wrapper = await mountLanding();

    expect(wrapper.find("[data-slideshow]").exists()).toBe(false);
    expect(wrapper.find("[data-hero] h1").exists()).toBe(true);
  });

  it("shows a tile per top-level collection, each opening its own page", async () => {
    mockFetchRoutes({
      "/collections": () =>
        jsonResponse(
          page([
            collection(),
            collection({ id: "c2", name: "Snacks", slug: "snacks" }),
            collection({ id: "c3", name: "T-Shirts", slug: "t-shirts", parentId: "c1" }),
          ]),
        ),
      "/products": () => jsonResponse(page([])),
    });

    const wrapper = await mountLanding();

    const tiles = wrapper.findAll("[data-collection-tile]");
    expect(tiles.map((tile) => tile.text())).toEqual(["Shirts", "Snacks"]);
    expect(tiles.map((tile) => tile.attributes("href"))).toEqual([
      "/collections/shirts",
      "/collections/snacks",
    ]);
  });

  it("shows a collection's image on its tile, keeping the name readable", async () => {
    const imageUrl = "http://localhost:7070/kiranabar-images/images/shirts.jpg";
    mockFetchRoutes({
      "/collections": () =>
        jsonResponse(
          page([
            collection({ imageUrl }),
            collection({ id: "c2", name: "Snacks", slug: "snacks" }),
          ]),
        ),
      "/products": () => jsonResponse(page([])),
    });

    const wrapper = await mountLanding();

    const [withImage, plain] = wrapper.findAll("[data-collection-tile]");
    // Decorative: the tile's link text already names the collection.
    expect(withImage!.find("img").attributes()).toMatchObject({ src: imageUrl, alt: "" });
    expect(withImage!.text()).toBe("Shirts");
    expect(plain!.find("img").exists()).toBe(false);
    expect(plain!.text()).toBe("Snacks");
  });

  it("hides the collection section when there are no collections", async () => {
    mockFetchRoutes({
      "/collections": () => jsonResponse(page([])),
      "/products": () => jsonResponse(page([])),
    });

    const wrapper = await mountLanding();

    expect(wrapper.find("[data-collections]").exists()).toBe(false);
  });

  it("shows the newest products with sale and sold-out badges, linking to each product", async () => {
    const fetchMock = mockFetchRoutes({
      "/collections": () => jsonResponse(page([])),
      "/products": () =>
        jsonResponse(
          page([
            product({ salePrice: "20.00" }),
            product({
              id: "p2",
              name: "Hoodie",
              slug: "hoodie",
              inventory: { quantityAvailable: 0, quantityReserved: 0, version: 0 },
            }),
          ]),
        ),
    });

    const wrapper = await mountLanding();

    expect(requestedUrls(fetchMock, "/products")[0]?.searchParams.get("pageSize")).toBe("8");
    const section = wrapper.find("[data-new-arrivals]");
    expect(section.find("h2").text()).toBe("New arrivals");
    expect(section.find("a[href='/products']").text()).toBe("View all");

    const cards = section.findAll("article");
    expect(cards[0]!.find("a").attributes("href")).toBe("/products/classic-tee");
    expect(cards[0]!.find("[data-sale]").text()).toBe("Sale");
    expect(cards[0]!.find("[data-sold-out]").exists()).toBe(false);
    expect(cards[1]!.find("[data-sold-out]").text()).toBe("Sold out");
    expect(cards[1]!.find("[data-sale]").exists()).toBe(false);
  });

  // Its own reasons: the footer's strip just below already covers cash on
  // delivery, delivery and returns.
  it("gives four reasons to shop here, each with an icon and where to go next", async () => {
    mockFetchRoutes({
      "/collections": () => jsonResponse(page([])),
      "/products": () => jsonResponse(page([])),
    });

    const wrapper = await mountLanding();

    const benefits = wrapper.findAll("[data-benefits] [data-benefit]");
    expect(benefits.map((benefit) => benefit.find("h3").text())).toEqual([
      "Track your order",
      "Change your mind?",
      "Reviews from real buyers",
      "Help on WhatsApp",
    ]);
    for (const benefit of benefits) {
      expect(benefit.find("svg[aria-hidden='true']").exists()).toBe(true);
    }
    expect(benefits[0]!.text()).toContain("email updates at every step");
    expect(benefits[1]!.text()).toContain("Cancel your order yourself any time before it ships.");
    expect(benefits[2]!.text()).toContain("Only customers who received a product can review it");
    expect(benefits[3]!.text()).toContain("Monday to Saturday, 7:00 AM – 5:00 PM");
    expect(
      benefits.map((benefit) => {
        const link = benefit.find("a");
        return link.exists() ? [link.text(), link.attributes("href")] : null;
      }),
    ).toEqual([
      ["Track order", "/track-order"],
      null,
      null,
      ["Chat on WhatsApp", "https://wa.me/923344695252"],
    ]);
  });

  it("still shows the rest of the page when products can't be loaded", async () => {
    mockFetchRoutes({
      "/collections": () => jsonResponse(page([collection()])),
      "/products": () =>
        jsonResponse(
          { error: { code: "INTERNAL_SERVER_ERROR", message: "Internal server error" } },
          500,
        ),
    });

    const wrapper = await mountLanding();

    expect(wrapper.find("[data-new-arrivals] [role=alert]").text()).toContain(
      "couldn't load new arrivals",
    );
    expect(wrapper.find("[data-hero] h1").exists()).toBe(true);
    expect(wrapper.findAll("[data-collection-tile]")).toHaveLength(1);
  });
});
