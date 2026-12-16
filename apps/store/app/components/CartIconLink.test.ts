import type { Cart, CartItem, PublicUser } from "@kiranabar/types";
import { mountSuspended } from "@nuxt/test-utils/runtime";
import { flushPromises } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import { clearNuxtData, useState } from "#imports";
import { jsonResponse, mockFetchRoutes, requestedUrls } from "../test/mock-fetch";
import CartIconLink from "./CartIconLink.vue";

function line(productId: string, quantity: number): CartItem {
  return {
    productId,
    product: {
      id: productId,
      name: "Classic Tee",
      slug: "classic-tee",
      price: "2499.00",
      salePrice: null,
      currency: "PKR",
      status: "ACTIVE",
      image: null,
    },
    variantId: null,
    variant: null,
    quantity,
    unitPrice: "2499.00",
    lineTotal: (2499 * quantity).toFixed(2),
  };
}

function cart(...items: CartItem[]): { data: Cart } {
  return {
    data: {
      id: "cart1",
      items,
      subtotal: "0.00",
      shippingFee: "0.00",
      total: "0.00",
      freeShippingThreshold: null,
      currency: "PKR",
    },
  };
}

const USER: PublicUser = {
  id: "u1",
  email: "jane@example.com",
  role: "CUSTOMER",
  createdAt: "2026-01-01T00:00:00.000Z",
};

// Unmounted after each test, so an earlier test's link can't react (and
// fetch) when a later one signs in or out.
const mounted: { unmount(): void }[] = [];

async function mountLink() {
  const wrapper = await mountSuspended(CartIconLink);
  mounted.push(wrapper);
  await flushPromises();
  return wrapper;
}

const badge = (wrapper: Awaited<ReturnType<typeof mountLink>>) => wrapper.find("[data-cart-count]");

describe("CartIconLink", () => {
  afterEach(() => {
    mounted.splice(0).forEach((wrapper) => wrapper.unmount());
    vi.unstubAllGlobals();
    clearNuxtData();
    useState("cart-count").value = null;
    useState("auth-user").value = null;
  });

  it("links to the cart with a bag icon and the number of items in it", async () => {
    mockFetchRoutes({ "/cart": () => jsonResponse(cart(line("p1", 2), line("p2", 1))) });

    const wrapper = await mountLink();

    const link = wrapper.find("a[href='/cart']");
    expect(link.find("svg[aria-hidden='true']").exists()).toBe(true);
    // Units, not lines: two of one tee and one of another is 3.
    expect(badge(wrapper).text()).toBe("3");
    expect(link.attributes("aria-label")).toBe("Cart, 3 items");
  });

  it("says 1 item, and shows 0 for an empty cart", async () => {
    mockFetchRoutes({ "/cart": () => jsonResponse(cart(line("p1", 1))) });
    const one = await mountLink();
    expect(one.find("a").attributes("aria-label")).toBe("Cart, 1 item");

    vi.unstubAllGlobals();
    mockFetchRoutes({ "/cart": () => jsonResponse(cart()) });
    const empty = await mountLink();
    expect(badge(empty).text()).toBe("0");
    expect(empty.find("a").attributes("aria-label")).toBe("Cart, 0 items");
  });

  it("shows no number when the cart can't be loaded", async () => {
    mockFetchRoutes({
      "/cart": () => jsonResponse({ error: { code: "INTERNAL", message: "Down" } }, 500),
    });

    const wrapper = await mountLink();

    expect(badge(wrapper).exists()).toBe(false);
    expect(wrapper.find("a").attributes("aria-label")).toBe("Cart");
  });

  it("follows the cart as it changes anywhere on the site", async () => {
    mockFetchRoutes({
      "/cart/items/p1": () => jsonResponse(cart(line("p1", 4))),
      "/cart/items": () => jsonResponse(cart(line("p1", 1), line("p2", 1))),
      "/cart": () => jsonResponse(cart(line("p1", 1))),
    });
    const wrapper = await mountLink();
    const { addItem, updateItem } = useCart();

    await addItem({ productId: "p2", quantity: 1 });
    await flushPromises();
    expect(badge(wrapper).text()).toBe("2");

    await updateItem("p1", 4);
    await flushPromises();
    expect(badge(wrapper).text()).toBe("4");
  });

  // Signing in merges the guest cart into the account's; signing out
  // leaves the shopper with a different (guest) cart.
  it("reloads the count when someone signs in or out", async () => {
    let items = [line("p1", 1)];
    const fetchMock = mockFetchRoutes({ "/cart": () => jsonResponse(cart(...items)) });
    const wrapper = await mountLink();
    expect(badge(wrapper).text()).toBe("1");

    items = [line("p1", 1), line("p2", 5)];
    useState("auth-user").value = USER;
    await flushPromises();
    expect(badge(wrapper).text()).toBe("6");

    items = [];
    useState("auth-user").value = null;
    await flushPromises();
    expect(badge(wrapper).text()).toBe("0");
    expect(requestedUrls(fetchMock, "/cart")).toHaveLength(3);
  });

  it("drops to 0 once an order is placed, since checkout empties the cart", async () => {
    let items = [line("p1", 2)];
    mockFetchRoutes({
      "/orders/checkout": () => {
        items = [];
        return jsonResponse({ data: { id: "o1" } }, 201);
      },
      "/cart": () => jsonResponse(cart(...items)),
    });
    const wrapper = await mountLink();
    expect(badge(wrapper).text()).toBe("2");

    await useOrders().placeOrder({
      paymentMethod: "CASH_ON_DELIVERY",
      shippingAddress: {
        recipientName: "Jane Doe",
        phone: "+923001234567",
        line1: "123 Main St",
        line2: undefined,
        city: "Lahore",
        state: "Punjab",
        postalCode: "54000",
        country: "PK",
      },
    });
    await flushPromises();

    expect(badge(wrapper).text()).toBe("0");
  });
});
