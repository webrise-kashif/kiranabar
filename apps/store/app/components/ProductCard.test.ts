import type { Product, ProductVariant } from "@kiranabar/types";
import { mountSuspended } from "@nuxt/test-utils/runtime";
import { flushPromises } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import { jsonResponse, mockFetchRoutes } from "../test/mock-fetch";
import ProductCard from "./ProductCard.vue";

function product(overrides: Partial<Product> = {}): Product {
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
    collectionId: null,
    collection: null,
    videoUrl: null,
    images: [],
    inventory: { quantityAvailable: 10, quantityReserved: 0, version: 0 },
    variants: [],
    rating: { average: null, count: 0 },
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

function variant(overrides: Partial<ProductVariant> = {}): ProductVariant {
  return {
    id: "v1",
    productId: "p1",
    sku: "TSHIRT-001-RED",
    price: "26.00",
    salePrice: null,
    currency: "USD",
    attributes: { color: "Red" },
    status: "ACTIVE",
    images: [],
    inventory: { quantityAvailable: 5, quantityReserved: 0, version: 0 },
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

const CART = { data: { id: "cart1", items: [], subtotal: "24.99", currency: "USD" } };

function mockCart() {
  const bodies: unknown[] = [];
  mockFetchRoutes({
    "/cart/items": (_url, init) => {
      bodies.push(JSON.parse(init?.body as string));
      return jsonResponse(CART, 201);
    },
  });
  return bodies;
}

function mountCard(props: Partial<Product> = {}) {
  return mountSuspended(ProductCard, { props: { product: product(props) } });
}

describe("ProductCard", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("adds one unit to the cart from the card and confirms it", async () => {
    const bodies = mockCart();
    const wrapper = await mountCard();

    await wrapper.find("button[data-add-to-cart]").trigger("click");
    await flushPromises();

    expect(wrapper.find("button[data-add-to-cart]").attributes("aria-label")).toBe("Add to cart");
    expect(bodies).toEqual([{ productId: "p1", quantity: 1 }]);
    expect(wrapper.find("[role=status]").text()).toBe("Added to cart.");
  });

  it("links the image and the title to the product's page, and the collection to its page", async () => {
    const wrapper = await mountCard({
      collectionId: "c1",
      collection: { id: "c1", name: "Shirts", slug: "shirts" },
      images: [
        {
          id: "i1",
          url: "https://cdn.example.com/tee.jpg",
          altText: "Tee, front",
          position: 0,
          isPrimary: true,
          variantId: null,
        },
      ],
    });

    expect(wrapper.find("a img").attributes("alt")).toBe("Tee, front");
    // Loads as it's scrolled near, in a box sized for its 11:12 shape (no jump).
    expect(wrapper.find("a img").attributes()).toMatchObject({
      loading: "lazy",
      decoding: "async",
      width: "550",
      height: "600",
    });
    expect(wrapper.find("a:has(img)").attributes("href")).toBe("/products/classic-tee");
    expect(wrapper.find("h2 a").text()).toBe("Classic Tee");
    expect(wrapper.find("h2 a").attributes("href")).toBe("/products/classic-tee");

    const collection = wrapper.find("a[data-collection]");
    expect(collection.text()).toBe("Shirts");
    expect(collection.attributes("href")).toBe("/collections/shirts");

    expect(wrapper.find("a [data-price]").exists()).toBe(false);
    expect(wrapper.find("[data-price]").text()).toBe("$24.99");
  });

  it("shows the star rating and how many reviews it's from", async () => {
    const wrapper = await mountSuspended(ProductCard, {
      props: { product: product({ rating: { average: 4.5, count: 12 } }) },
    });

    const rating = wrapper.get("[data-rating]");
    expect(rating.get("[role='img']").attributes("aria-label")).toBe("Rated 4.5 out of 5");
    // Shown as "(12)", but read out in words.
    expect(rating.get("[data-rating-count]").text()).toBe("(12)");
    expect(rating.get("[data-rating-count]").attributes("aria-hidden")).toBe("true");
    expect(rating.get(".sr-only").text()).toBe("12 reviews");
  });

  it("shows no stars before anyone has reviewed it", async () => {
    const wrapper = await mountSuspended(ProductCard, { props: { product: product() } });

    expect(wrapper.find("[data-rating]").exists()).toBe(false);
  });

  it("marks a product on sale and shows the struck-through original before the sale price", async () => {
    const wrapper = await mountCard({ price: "185.00", salePrice: "165.00" });

    expect(wrapper.find("[data-sale]").text()).toBe("Sale");
    const price = wrapper.find("[data-price]");
    expect(price.text()).toMatch(/^\$185\.00\s*\$165\.00$/);
    expect(price.find("s").text()).toBe("$185.00");
  });

  it("shows neither a sale badge nor a struck-through price at full price", async () => {
    const wrapper = await mountCard({ price: "24.99", salePrice: null });

    expect(wrapper.find("[data-sale]").exists()).toBe(false);
    expect(wrapper.find("[data-price] s").exists()).toBe(false);
  });

  it("leaves the collection out for a product in no collection", async () => {
    const wrapper = await mountCard({ collectionId: null, collection: null });

    expect(wrapper.find("[data-collection]").exists()).toBe(false);
  });

  it("shows icon-only actions, named for screen readers and with a tooltip", async () => {
    const wrapper = await mountCard();

    // Cart first, then quick view -- stacked in that order in the panel.
    expect(wrapper.findAll("button").map((button) => button.attributes("aria-label"))).toEqual([
      "Add to cart",
      "Quick view",
    ]);
    for (const [selector, name] of [
      ["button[data-quick-view]", "Quick view"],
      ["button[data-add-to-cart]", "Add to cart"],
    ] as const) {
      const button = wrapper.find(selector);
      expect(button.text()).toBe("");
      expect(button.find("svg").attributes("aria-hidden")).toBe("true");
      expect(button.attributes()).toMatchObject({ "aria-label": name, title: name });
    }
  });

  it("disables Add to cart for a sold-out product", async () => {
    const wrapper = await mountCard({
      inventory: { quantityAvailable: 0, quantityReserved: 0, version: 1 },
    });

    expect(wrapper.find("button[data-add-to-cart]").attributes("disabled")).toBeDefined();
  });

  it("shows the API's reason when the cart rejects the item", async () => {
    mockFetchRoutes({
      "/cart/items": () =>
        jsonResponse(
          { error: { code: "BAD_REQUEST", message: 'Only 10 unit(s) of "Classic Tee" available' } },
          400,
        ),
    });
    const wrapper = await mountCard();

    await wrapper.find("button[data-add-to-cart]").trigger("click");
    await flushPromises();

    expect(wrapper.find("[role=alert]").text()).toBe('Only 10 unit(s) of "Classic Tee" available');
    expect(wrapper.find("[role=status]").exists()).toBe(false);
  });

  it("offers to choose options instead of adding a product with variants, opening the quick view", async () => {
    const fetchMock = mockFetchRoutes({});
    const wrapper = await mountCard({ variants: [variant()] });

    const button = wrapper.find("button[data-add-to-cart]");
    expect(button.attributes("aria-label")).toBe("Choose options");

    await button.trigger("click");
    await flushPromises();

    expect(wrapper.find("[role=dialog]").exists()).toBe(true);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  describe("quick view", () => {
    it("opens a dialog with the product's details and a link to its full page, without leaving the listing", async () => {
      const wrapper = await mountCard({
        price: "24.99",
        salePrice: "19.99",
        images: [
          {
            id: "i1",
            url: "https://cdn.example.com/tee.jpg",
            altText: "Tee, front",
            position: 0,
            isPrimary: true,
            variantId: null,
          },
        ],
      });
      expect(wrapper.find("[role=dialog]").exists()).toBe(false);

      await wrapper.find("button[data-quick-view]").trigger("click");

      const dialog = wrapper.find("[role=dialog]");
      expect(dialog.attributes("aria-modal")).toBe("true");
      expect(dialog.find("h2").text()).toBe("Classic Tee");
      expect(dialog.text()).toContain("Soft cotton, relaxed fit.");
      expect(dialog.text()).toContain("$19.99");
      expect(dialog.find("s").text()).toBe("$24.99");
      expect(dialog.find("[data-stock]").text()).toBe("In stock");
      expect(dialog.find("img").attributes("src")).toBe("https://cdn.example.com/tee.jpg");
      expect(dialog.find("img").attributes()).toMatchObject({
        decoding: "async",
        width: "600",
        height: "600",
      });
      expect(dialog.find("a[href='/products/classic-tee']").text()).toBe("View full details");
    });

    it("closes from its close button", async () => {
      const wrapper = await mountCard();

      await wrapper.find("button[data-quick-view]").trigger("click");
      await wrapper.find("[role=dialog] button[aria-label='Close']").trigger("click");

      expect(wrapper.find("[role=dialog]").exists()).toBe(false);
    });

    // Dispatched on <body>, not the dialog: adding disables the submit
    // button for the request, which drops focus out of the dialog, and
    // Escape must still close it from there.
    it("closes with Escape, even when focus has left the dialog", async () => {
      const wrapper = await mountCard();

      await wrapper.find("button[data-quick-view]").trigger("click");
      document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
      await nextTick();

      expect(wrapper.find("[role=dialog]").exists()).toBe(false);
    });

    it("adds the chosen quantity to the cart and confirms it", async () => {
      const bodies = mockCart();
      const wrapper = await mountCard();

      await wrapper.find("button[data-quick-view]").trigger("click");
      const dialog = wrapper.find("[role=dialog]");
      await dialog.find("input[type=number]").setValue(3);
      await dialog.find("form").trigger("submit");
      await flushPromises();

      expect(bodies).toEqual([{ productId: "p1", quantity: 3 }]);
      expect(wrapper.find("[role=dialog] [role=status]").text()).toBe("Added to cart.");
    });

    describe("video", () => {
      const YOUTUBE = "https://youtu.be/dQw4w9WgXcQ";
      const PHOTO = {
        id: "i1",
        url: "https://cdn.example.com/tee.jpg",
        altText: "Tee, front",
        position: 0,
        isPrimary: true,
        variantId: null,
      };

      async function openQuickView(props: Partial<Product>) {
        const wrapper = await mountCard(props);
        await wrapper.find("button[data-quick-view]").trigger("click");
        return { wrapper, dialog: () => wrapper.find("[role=dialog]") };
      }

      it("opens on the product's video, playing it only when asked", async () => {
        const { dialog } = await openQuickView({ images: [PHOTO], videoUrl: YOUTUBE });

        expect(dialog().find("button[aria-label='Show video']").attributes("aria-pressed")).toBe(
          "true",
        );
        expect(
          dialog().find("img[src='https://cdn.example.com/tee.jpg'][width='600']").exists(),
        ).toBe(false);
        expect(dialog().find("iframe").exists()).toBe(false);

        await dialog().find("button[aria-label='Play video']").trigger("click");

        expect(dialog().find("iframe").attributes("src")).toBe(
          "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?autoplay=1&rel=0",
        );
      });

      it("switches to the photo and back", async () => {
        const { dialog } = await openQuickView({ images: [PHOTO], videoUrl: YOUTUBE });

        await dialog().find("button[aria-label='Show image 1']").trigger("click");
        expect(dialog().find("img[width='600']").attributes("src")).toBe(
          "https://cdn.example.com/tee.jpg",
        );
        expect(dialog().find("iframe").exists()).toBe(false);

        await dialog().find("button[aria-label='Show video']").trigger("click");
        expect(dialog().find("iframe").exists()).toBe(true);
      });

      it("plays an uploaded file in the browser's player", async () => {
        const file = "https://cdn.example.com/videos/abc.mp4";
        const { dialog } = await openQuickView({ images: [PHOTO], videoUrl: file });

        expect(dialog().find("video").attributes("src")).toBe(file);
      });

      it("shows the chosen variant's photo in place of the video", async () => {
        const red = { ...PHOTO, id: "i2", url: "https://cdn.example.com/red.jpg", variantId: "v1" };
        const { dialog } = await openQuickView({
          images: [PHOTO],
          videoUrl: YOUTUBE,
          variants: [variant({ images: [red] })],
        });

        await dialog().find("input[type=radio]").setValue();

        expect(dialog().find("img[width='600']").attributes("src")).toBe(
          "https://cdn.example.com/red.jpg",
        );
      });

      it("shows no video controls for a product without one", async () => {
        const { dialog } = await openQuickView({ images: [PHOTO] });

        expect(dialog().find("button[aria-label='Show video']").exists()).toBe(false);
        expect(dialog().find("button[aria-label='Show image 1']").exists()).toBe(false);
      });
    });

    it("makes the shopper choose an option, then prices and adds that variant", async () => {
      const bodies = mockCart();
      const wrapper = await mountCard({
        variants: [
          variant(),
          variant({
            id: "v2",
            attributes: { color: "Blue" },
            price: "28.00",
            inventory: { quantityAvailable: 0, quantityReserved: 0, version: 0 },
          }),
        ],
      });

      await wrapper.find("button[data-quick-view]").trigger("click");
      const dialog = () => wrapper.find("[role=dialog]");
      const submit = () => dialog().find("button[type=submit]");
      expect(dialog().find("[data-stock]").text()).toBe("Choose an option");
      expect(submit().attributes("disabled")).toBeDefined();

      const options = dialog().findAll("input[type=radio]");
      await options[1]!.setValue();
      expect(dialog().text()).toContain("$28.00");
      expect(dialog().find("[data-stock]").text()).toBe("Out of stock");
      expect(submit().attributes("disabled")).toBeDefined();

      await options[0]!.setValue();
      expect(dialog().text()).toContain("$26.00");
      expect(dialog().find("[data-stock]").text()).toBe("In stock");
      await dialog().find("form").trigger("submit");
      await flushPromises();

      expect(bodies).toEqual([{ productId: "p1", variantId: "v1", quantity: 1 }]);
    });
  });
});
