import { mountSuspended } from "@nuxt/test-utils/runtime";
import { flushPromises } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import { clearNuxtData } from "#imports";
import { jsonResponse, mockFetchRoutes } from "../../test/mock-fetch";
import ProductPage from "./[slug].vue";
import { STORE_CONTACT_ROUTE } from "../../test/store-contact";

function image(overrides: Record<string, unknown> = {}) {
  return {
    id: "i1",
    url: "https://cdn.example.com/tee-front.jpg",
    altText: "Tee, front",
    position: 0,
    isPrimary: true,
    variantId: null,
    ...overrides,
  };
}

function product(overrides: Record<string, unknown> = {}) {
  return {
    id: "p1",
    name: "Classic Tee",
    slug: "classic-tee",
    description: "Soft cotton, relaxed fit.",
    sku: "TSHIRT-001",
    price: "24.99",
    salePrice: null,
    currency: "USD",
    status: "ACTIVE",
    collectionId: "c1",
    collection: { id: "c1", name: "Shirts", slug: "shirts" },
    images: [image()],
    videoUrl: null,
    inventory: { quantityAvailable: 10, quantityReserved: 0, version: 0 },
    variants: [],
    rating: { average: null, count: 0 },
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

async function mountAt(slug: string) {
  const wrapper = await mountSuspended(ProductPage, { route: `/products/${slug}` });
  await flushPromises();
  return wrapper;
}

describe("Product detail page", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    // useAsyncData caches by key across mounts within the test Nuxt app.
    clearNuxtData();
  });

  it("shows the product's name, collection, description, and sale price", async () => {
    mockFetchRoutes({
      "/products/classic-tee": () =>
        jsonResponse({ data: product({ price: "24.99", salePrice: "19.99" }) }),
    });

    const wrapper = await mountAt("classic-tee");

    expect(wrapper.find("h1").text()).toBe("Classic Tee");
    expect(wrapper.text()).toContain("Shirts");
    expect(wrapper.text()).toContain("Soft cotton, relaxed fit.");
    expect(wrapper.find("[data-price]").text()).toContain("$19.99");
    expect(wrapper.find("[data-price] s").text()).toBe("$24.99");
  });

  it("shows the description with its formatting: bold text and lists", async () => {
    mockFetchRoutes({
      "/products/classic-tee": () =>
        jsonResponse({
          data: product({ description: "Our **softest** tee.\n\n- Cotton\n- Relaxed fit" }),
        }),
    });

    const wrapper = await mountAt("classic-tee");

    const description = wrapper.get("[data-description]");
    expect(description.find("strong").text()).toBe("softest");
    expect(description.findAll("li").map((li) => li.text())).toEqual(["Cotton", "Relaxed fit"]);
    expect(description.text()).not.toContain("**");
  });

  it("shows a trail from home through the product's collection", async () => {
    mockFetchRoutes({ "/products/classic-tee": () => jsonResponse({ data: product() }) });

    const wrapper = await mountAt("classic-tee");

    const trail = wrapper.get("nav[aria-label=Breadcrumb]");
    expect(trail.findAll("a").map((link) => [link.text(), link.attributes("href")])).toEqual([
      ["Home", "/"],
      ["Shirts", "/collections/shirts"],
    ]);
    expect(trail.get("[aria-current=page]").text()).toBe("Classic Tee");
  });

  it("shows the stars and review count by the title, linking down to the reviews", async () => {
    const fetchMock = mockFetchRoutes({
      "/products/classic-tee/reviews": () =>
        jsonResponse({
          data: {
            items: [],
            total: 0,
            page: 1,
            pageSize: 10,
            summary: { average: 4.5, count: 12, breakdown: { 1: 0, 2: 0, 3: 1, 4: 4, 5: 7 } },
          },
        }),
      "/products/classic-tee": () =>
        jsonResponse({ data: product({ rating: { average: 4.5, count: 12 } }) }),
    });

    const wrapper = await mountAt("classic-tee");

    const rating = wrapper.get("a[data-rating]");
    expect(rating.attributes("href")).toBe("#reviews");
    expect(rating.get("[role='img']").attributes("aria-label")).toBe("Rated 4.5 out of 5");
    expect(rating.text()).toContain("12 reviews");
    // The reviews section itself, further down the page.
    expect(wrapper.find("section#reviews").exists()).toBe(true);
    expect(
      fetchMock.mock.calls.some(([input]) =>
        String(input).includes("/products/classic-tee/reviews"),
      ),
    ).toBe(true);
  });

  it("shows no stars by the title before anyone has reviewed it", async () => {
    mockFetchRoutes({
      "/products/classic-tee/reviews": () =>
        jsonResponse({
          data: {
            items: [],
            total: 0,
            page: 1,
            pageSize: 10,
            summary: { average: null, count: 0, breakdown: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 } },
          },
        }),
      "/products/classic-tee": () => jsonResponse({ data: product() }),
    });

    const wrapper = await mountAt("classic-tee");

    expect(wrapper.find("[data-rating]").exists()).toBe(false);
    expect(wrapper.get("section#reviews").text()).toContain("No reviews yet.");
  });

  it("shows how much a sale saves, and nothing about savings without one", async () => {
    mockFetchRoutes({
      "/products/flower-bracelet": () =>
        jsonResponse({
          data: product({
            slug: "flower-bracelet",
            price: "3999.00",
            salePrice: "1619.10",
            currency: "PKR",
          }),
        }),
    });
    const wrapper = await mountAt("flower-bracelet");
    expect(wrapper.find("[data-saving]").text()).toBe("| Save Rs\u00a02,379.90 (59% off)");

    mockFetchRoutes({
      "/products/plain-ring": () =>
        jsonResponse({ data: product({ slug: "plain-ring", price: "1500.00", currency: "PKR" }) }),
    });
    const unsold = await mountAt("plain-ring");
    expect(unsold.find("[data-saving]").exists()).toBe(false);
  });

  it("shows a not-found message with a link back to the shop for an unknown product", async () => {
    mockFetchRoutes({
      "/products/nope": () =>
        jsonResponse({ error: { code: "NOT_FOUND", message: "Product not found" } }, 404),
    });

    const wrapper = await mountAt("nope");

    expect(wrapper.find("h1").text()).toBe("Product not found");
    expect(wrapper.find("a[href='/']").text()).toBe("Back to shop");
  });

  it("shows an alert when the product can't be loaded for another reason", async () => {
    mockFetchRoutes({
      "/products/classic-tee": () =>
        jsonResponse(
          { error: { code: "INTERNAL_SERVER_ERROR", message: "Internal server error" } },
          500,
        ),
    });

    const wrapper = await mountAt("classic-tee");

    expect(wrapper.find("[role=alert]").text()).toContain("couldn't load this product");
    expect(wrapper.text()).not.toContain("Product not found");
  });

  it("shows the primary image large, swaps it from the thumbnails, and leaves variant photos out", async () => {
    mockFetchRoutes({
      "/products/classic-tee": () =>
        jsonResponse({
          data: product({
            images: [
              image({
                id: "i2",
                url: "https://cdn.example.com/tee-back.jpg",
                altText: "Tee, back",
                position: 1,
                isPrimary: false,
              }),
              image(),
              image({
                id: "i3",
                url: "https://cdn.example.com/tee-red.jpg",
                altText: "Red tee",
                isPrimary: false,
                variantId: "v1",
              }),
            ],
          }),
        }),
    });

    const wrapper = await mountAt("classic-tee");

    const main = () => wrapper.find("[data-main-image]");
    expect(main().attributes("src")).toBe("https://cdn.example.com/tee-front.jpg");
    // The page's biggest image: fetched first, in a box sized for it.
    expect(main().attributes()).toMatchObject({
      loading: "eager",
      fetchpriority: "high",
      width: "800",
      height: "800",
    });

    const thumbnails = wrapper.findAll("button[aria-label^='Show image']");
    for (const thumb of thumbnails) {
      expect(thumb.find("img").attributes()).toMatchObject({
        loading: "lazy",
        decoding: "async",
        width: "80",
        height: "80",
      });
    }
    expect(thumbnails.map((thumb) => thumb.find("img").attributes("alt"))).toEqual([
      "Tee, front",
      "Tee, back",
    ]);

    await thumbnails[1]!.trigger("click");

    expect(main().attributes()).toMatchObject({
      src: "https://cdn.example.com/tee-back.jpg",
      alt: "Tee, back",
    });
  });

  describe("video", () => {
    const YOUTUBE = "https://youtu.be/dQw4w9WgXcQ";
    const thumb = (wrapper: Awaited<ReturnType<typeof mountAt>>) =>
      wrapper.find("button[aria-label='Show video']");
    const playButton = (wrapper: Awaited<ReturnType<typeof mountAt>>) =>
      wrapper.find("button[aria-label='Play video']");

    it("opens on the video, first in the gallery, with YouTube's player loaded only on play", async () => {
      mockFetchRoutes({
        "/products/classic-tee": () => jsonResponse({ data: product({ videoUrl: YOUTUBE }) }),
      });
      const wrapper = await mountAt("classic-tee");

      // First in the strip, chosen, with YouTube's still of the video.
      const buttons = wrapper.findAll("[data-gallery] button");
      expect(buttons[0]?.attributes("aria-label")).toBe("Show video");
      expect(thumb(wrapper).attributes("aria-pressed")).toBe("true");
      expect(thumb(wrapper).find("img").attributes("src")).toBe(
        "https://i.ytimg.com/vi/dQw4w9WgXcQ/mqdefault.jpg",
      );
      // In the photo's place: the still and a play button, not the player yet.
      expect(wrapper.find("[data-main-image]").exists()).toBe(false);
      expect(playButton(wrapper).find("img").attributes("src")).toBe(
        "https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg",
      );
      expect(wrapper.find("iframe").exists()).toBe(false);

      await playButton(wrapper).trigger("click");

      const player = wrapper.find("iframe");
      expect(player.attributes("src")).toBe(
        "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?autoplay=1&rel=0",
      );
      expect(player.attributes("title")).toBe("Classic Tee video");
    });

    it("switches to a photo from its thumbnail, and back to the video, playing it", async () => {
      mockFetchRoutes({
        "/products/classic-tee": () => jsonResponse({ data: product({ videoUrl: YOUTUBE }) }),
      });
      const wrapper = await mountAt("classic-tee");

      await wrapper.find("button[aria-label='Show image 1']").trigger("click");
      expect(wrapper.find("[data-main-image]").attributes("src")).toBe(
        "https://cdn.example.com/tee-front.jpg",
      );
      expect(playButton(wrapper).exists()).toBe(false);
      expect(thumb(wrapper).attributes("aria-pressed")).toBe("false");

      // Choosing the video's thumbnail means "watch it".
      await thumb(wrapper).trigger("click");
      expect(wrapper.find("iframe").attributes("src")).toContain("autoplay=1");
    });

    it("opens on an uploaded video file, waiting to be played", async () => {
      const file = "https://cdn.example.com/videos/abc.mp4";
      mockFetchRoutes({
        "/products/classic-tee": () => jsonResponse({ data: product({ videoUrl: file }) }),
      });
      const wrapper = await mountAt("classic-tee");

      const video = wrapper.find("main video");
      expect(video.attributes("src")).toBe(file);
      expect(video.attributes()).toHaveProperty("controls");
      expect(video.attributes()).not.toHaveProperty("autoplay");
      expect(wrapper.findAll("[data-gallery] button")[0]?.attributes("aria-label")).toBe(
        "Show video",
      );
    });

    it("shows the video alone when there are no photos", async () => {
      mockFetchRoutes({
        "/products/classic-tee": () =>
          jsonResponse({ data: product({ images: [], videoUrl: YOUTUBE }) }),
      });
      const wrapper = await mountAt("classic-tee");

      expect(playButton(wrapper).exists()).toBe(true);
      expect(wrapper.find("[data-gallery]").exists()).toBe(false);
    });

    it("offers no video when the product has none", async () => {
      mockFetchRoutes({ "/products/classic-tee": () => jsonResponse({ data: product() }) });
      const wrapper = await mountAt("classic-tee");

      expect(thumb(wrapper).exists()).toBe(false);
      expect(wrapper.find("[data-main-image]").exists()).toBe(true);
    });
  });

  it("shows stock status, disabling Add to cart when nothing is available", async () => {
    mockFetchRoutes({
      "/products/classic-tee": () => jsonResponse({ data: product() }),
      "/products/sold-out": () =>
        jsonResponse({
          data: product({
            slug: "sold-out",
            inventory: { quantityAvailable: 0, quantityReserved: 0, version: 3 },
          }),
        }),
    });

    const inStock = await mountAt("classic-tee");
    expect(inStock.find("[data-stock]").text()).toBe("In stock");
    expect(inStock.find("button[type=submit]").attributes("disabled")).toBeUndefined();

    const soldOut = await mountAt("sold-out");
    expect(soldOut.find("[data-stock]").text()).toBe("Out of stock");
    expect(soldOut.find("button[type=submit]").attributes("disabled")).toBeDefined();
  });

  it("adds the chosen quantity to the cart and confirms it", async () => {
    let postBody: unknown;
    mockFetchRoutes({
      "/products/classic-tee": () => jsonResponse({ data: product() }),
      "/cart/items": (_url, init) => {
        postBody = JSON.parse(init?.body as string);
        return jsonResponse(
          { data: { id: "cart1", items: [], subtotal: "49.98", currency: "USD" } },
          201,
        );
      },
    });
    const wrapper = await mountAt("classic-tee");

    const quantity = wrapper.find("input[type=number]");
    await quantity.setValue(2);
    await quantity.trigger("change");
    await wrapper.find("form").trigger("submit");
    await flushPromises();

    expect(postBody).toEqual({ productId: "p1", quantity: 2 });
    expect(wrapper.find("[role=status]").text()).toContain("Added to cart");
  });

  it("sets the quantity with − and + buttons, within what's in stock", async () => {
    let postBody: unknown;
    mockFetchRoutes({
      "/products/classic-tee": () =>
        jsonResponse({
          data: product({ inventory: { quantityAvailable: 2, quantityReserved: 0, version: 0 } }),
        }),
      "/cart/items": (_url, init) => {
        postBody = JSON.parse(init?.body as string);
        return jsonResponse(
          { data: { id: "cart1", items: [], subtotal: "49.98", currency: "PKR" } },
          201,
        );
      },
    });
    const wrapper = await mountAt("classic-tee");

    const increase = wrapper.find("button[aria-label='Increase quantity']");
    await increase.trigger("click");
    expect(increase.attributes("disabled")).toBeDefined();
    await wrapper.find("form").trigger("submit");
    await flushPromises();

    expect(postBody).toEqual({ productId: "p1", quantity: 2 });
  });

  it.each([
    [3, "Hurry, only 3 left!"],
    [1, "Hurry, only 1 left!"],
  ])("warns when stock is low (%i left)", async (left, message) => {
    mockFetchRoutes({
      "/products/classic-tee": () =>
        jsonResponse({
          data: product({
            inventory: { quantityAvailable: left, quantityReserved: 0, version: 0 },
          }),
        }),
    });

    const wrapper = await mountAt("classic-tee");

    expect(wrapper.find("[data-low-stock]").text()).toBe(message);
  });

  it.each([
    ["plenty in stock", 6],
    ["sold out", 0],
  ])("doesn't warn when %s", async (_case, left) => {
    mockFetchRoutes({
      "/products/classic-tee": () =>
        jsonResponse({
          data: product({
            inventory: { quantityAvailable: left, quantityReserved: 0, version: 0 },
          }),
        }),
    });

    const wrapper = await mountAt("classic-tee");

    expect(wrapper.find("[data-low-stock]").exists()).toBe(false);
  });

  it("shows when an in-stock product should arrive, and no date for a sold-out one", async () => {
    mockFetchRoutes({
      "/products/classic-tee": () => jsonResponse({ data: product() }),
      "/products/sold-out": () =>
        jsonResponse({
          data: product({
            slug: "sold-out",
            inventory: { quantityAvailable: 0, quantityReserved: 0, version: 0 },
          }),
        }),
    });

    const inStock = await mountAt("classic-tee");
    expect(inStock.find("[data-delivery]").text()).toMatch(
      /^Expected delivery: \d{1,2}( [A-Z][a-z]+)? – \d{1,2} [A-Z][a-z]+$/,
    );

    const soldOut = await mountAt("sold-out");
    expect(soldOut.find("[data-delivery]").exists()).toBe(false);
  });

  describe("wishlist", () => {
    const WISHLIST_ROUTE = "/wishlist";

    it("saves the product, then offers to remove it", async () => {
      let postBody: unknown;
      mockFetchRoutes({
        "/products/classic-tee": () => jsonResponse({ data: product() }),
        [WISHLIST_ROUTE]: () => jsonResponse({ data: { items: [] } }),
        "/wishlist/items": (_url, init) => {
          postBody = JSON.parse(init?.body as string);
          return jsonResponse(
            { data: { items: [{ product: product(), addedAt: "2026-12-15T10:00:00.000Z" }] } },
            201,
          );
        },
      });
      const wrapper = await mountAt("classic-tee");

      const button = () => wrapper.find("button[data-wishlist]");
      expect(button().text()).toBe("Add to wishlist");
      expect(button().attributes("aria-pressed")).toBe("false");

      await button().trigger("click");
      await flushPromises();

      expect(postBody).toEqual({ productId: "p1" });
      expect(button().text()).toBe("Remove from wishlist");
      expect(button().attributes("aria-pressed")).toBe("true");
    });

    it("knows the product is already saved, and removes it", async () => {
      let deleted = false;
      mockFetchRoutes({
        "/products/classic-tee": () => jsonResponse({ data: product() }),
        [WISHLIST_ROUTE]: () =>
          jsonResponse({
            data: { items: [{ product: product(), addedAt: "2026-12-15T10:00:00.000Z" }] },
          }),
        "/wishlist/items/p1": () => {
          deleted = true;
          return jsonResponse({ data: { items: [] } });
        },
      });
      const wrapper = await mountAt("classic-tee");

      const button = () => wrapper.find("button[data-wishlist]");
      expect(button().text()).toBe("Remove from wishlist");

      await button().trigger("click");
      await flushPromises();

      expect(deleted).toBe(true);
      expect(button().text()).toBe("Add to wishlist");
    });
  });

  describe("WhatsApp enquiry", () => {
    afterEach(() => {
      clearNuxtData("store-contact");
    });

    it("opens a WhatsApp chat about this product with the number saved in the admin", async () => {
      mockFetchRoutes({
        ...STORE_CONTACT_ROUTE,
        "/products/classic-tee": () => jsonResponse({ data: product() }),
      });

      const wrapper = await mountAt("classic-tee");

      const link = wrapper.find("a[data-enquiry]");
      expect(link.text()).toBe("WhatsApp");
      expect(link.attributes()).toMatchObject({ target: "_blank", rel: "noopener noreferrer" });
      const url = new URL(link.attributes("href")!);
      expect(url.origin + url.pathname).toBe("https://wa.me/923009998888");
      const message = url.searchParams.get("text")!;
      expect(message).toContain("Classic Tee");
      expect(message).toMatch(/\/products\/classic-tee$/);
    });

    it("still offers it with the store's original number if the saved one can't be loaded", async () => {
      mockFetchRoutes({ "/products/classic-tee": () => jsonResponse({ data: product() }) });

      const wrapper = await mountAt("classic-tee");

      const url = new URL(wrapper.get("a[data-enquiry]").attributes("href")!);
      expect(url.origin + url.pathname).toBe("https://wa.me/923344695252");
    });
  });

  it.each([
    [13, "13 sold in the last 24 hours"],
    [1, "1 sold in the last 24 hours"],
  ])("shows recent sales (%i)", async (sold, message) => {
    mockFetchRoutes({
      "/products/classic-tee": () =>
        jsonResponse({ data: { ...product(), soldLast24Hours: sold } }),
    });

    const wrapper = await mountAt("classic-tee");

    expect(wrapper.find("[data-recent-sales]").text()).toBe(message);
  });

  it("says nothing about recent sales when there were none", async () => {
    mockFetchRoutes({
      "/products/classic-tee": () => jsonResponse({ data: { ...product(), soldLast24Hours: 0 } }),
    });

    const wrapper = await mountAt("classic-tee");

    expect(wrapper.find("[data-recent-sales]").exists()).toBe(false);
  });

  it("shows the API's reason when the cart rejects the item", async () => {
    mockFetchRoutes({
      "/products/classic-tee": () => jsonResponse({ data: product() }),
      "/cart/items": () =>
        jsonResponse(
          { error: { code: "BAD_REQUEST", message: 'Only 10 unit(s) of "Classic Tee" available' } },
          400,
        ),
    });
    const wrapper = await mountAt("classic-tee");

    await wrapper.find("form").trigger("submit");
    await flushPromises();

    expect(wrapper.find("[role=alert]").text()).toContain(
      'Only 10 unit(s) of "Classic Tee" available',
    );
    expect(wrapper.find("[role=status]").exists()).toBe(false);
  });

  describe("with variants", () => {
    function variant(overrides: Record<string, unknown> = {}) {
      return {
        id: "v1",
        productId: "p1",
        sku: "TSHIRT-001-RED-M",
        price: "26.99",
        salePrice: null,
        currency: "USD",
        attributes: { color: "Red", size: "M" },
        status: "ACTIVE",
        images: [],
        inventory: { quantityAvailable: 4, quantityReserved: 0, version: 0 },
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
        ...overrides,
      };
    }

    const RED_IMAGE = image({
      id: "i9",
      url: "https://cdn.example.com/tee-red.jpg",
      altText: "Red tee",
      isPrimary: false,
      variantId: "v1",
    });

    function mockProductWithVariants(extraRoutes: Parameters<typeof mockFetchRoutes>[0] = {}) {
      mockFetchRoutes({
        ...extraRoutes,
        "/products/classic-tee": () =>
          jsonResponse({
            data: product({
              images: [image(), RED_IMAGE],
              variants: [
                variant({ images: [RED_IMAGE] }),
                variant({
                  id: "v2",
                  sku: "TSHIRT-001-BLUE-M",
                  price: "24.99",
                  salePrice: "21.00",
                  attributes: { color: "Blue", size: "M" },
                  inventory: { quantityAvailable: 0, quantityReserved: 0, version: 0 },
                }),
              ],
            }),
          }),
      });
    }

    it("offers each variant by its attributes and requires a choice before adding to cart", async () => {
      mockProductWithVariants();
      const wrapper = await mountAt("classic-tee");

      const options = wrapper.findAll("label:has(input[type=radio])");
      expect(options.map((option) => option.text())).toEqual([
        "Color: Red · Size: M",
        "Color: Blue · Size: M",
      ]);
      expect(wrapper.find("button[type=submit]").attributes("disabled")).toBeDefined();
    });

    it("shows the chosen variant's photo in place of the product's video", async () => {
      mockFetchRoutes({
        "/products/classic-tee": () =>
          jsonResponse({
            data: product({
              videoUrl: "https://youtu.be/dQw4w9WgXcQ",
              images: [image(), RED_IMAGE],
              variants: [variant({ images: [RED_IMAGE] })],
            }),
          }),
      });
      const wrapper = await mountAt("classic-tee");
      expect(wrapper.find("[data-main-image]").exists()).toBe(false);

      await wrapper.find("input[type=radio][value=v1]").setValue(true);

      expect(wrapper.find("[data-main-image]").attributes("src")).toBe(
        "https://cdn.example.com/tee-red.jpg",
      );
    });

    it("switches price, stock, and photos to the chosen variant", async () => {
      mockProductWithVariants();
      const wrapper = await mountAt("classic-tee");

      await wrapper.find("input[type=radio][value=v1]").setValue(true);
      expect(wrapper.find("[data-price]").text()).toBe("$26.99");
      expect(wrapper.find("[data-stock]").text()).toBe("In stock");
      expect(wrapper.find("[data-main-image]").attributes("src")).toBe(
        "https://cdn.example.com/tee-red.jpg",
      );
      expect(wrapper.find("button[type=submit]").attributes("disabled")).toBeUndefined();

      await wrapper.find("input[type=radio][value=v2]").setValue(true);
      expect(wrapper.find("[data-price]").text()).toContain("$21.00");
      expect(wrapper.find("[data-price] s").text()).toBe("$24.99");
      expect(wrapper.find("[data-stock]").text()).toBe("Out of stock");
      // No photos of its own: falls back to the general gallery.
      expect(wrapper.find("[data-main-image]").attributes("src")).toBe(
        "https://cdn.example.com/tee-front.jpg",
      );
      expect(wrapper.find("button[type=submit]").attributes("disabled")).toBeDefined();
    });

    it("adds the chosen variant to the cart", async () => {
      let postBody: unknown;
      mockProductWithVariants({
        "/cart/items": (_url, init) => {
          postBody = JSON.parse(init?.body as string);
          return jsonResponse(
            { data: { id: "cart1", items: [], subtotal: "26.99", currency: "USD" } },
            201,
          );
        },
      });
      const wrapper = await mountAt("classic-tee");

      await wrapper.find("input[type=radio][value=v1]").setValue(true);
      await wrapper.find("form").trigger("submit");
      await flushPromises();

      expect(postBody).toEqual({ productId: "p1", variantId: "v1", quantity: 1 });
    });
  });
});
