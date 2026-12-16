import { mountSuspended } from "@nuxt/test-utils/runtime";
import { afterEach, describe, expect, it, vi } from "vitest";
import { clearNuxtData } from "#imports";
import { jsonResponse, mockFetchRoutes } from "../../test/mock-fetch";
import { formatMoney } from "../../utils/money";
import ShippingPage from "./shipping.vue";

const rs = (amount: string) => formatMoney(amount, "PKR");

function settings(overrides: Record<string, string | null> = {}) {
  return () =>
    jsonResponse({
      data: {
        shippingFee: "300.00",
        freeShippingThreshold: null,
        cashOnDeliveryLimit: null,
        ...overrides,
      },
    });
}

async function mountShipping() {
  return mountSuspended(ShippingPage, { route: "/policies/shipping" });
}

describe("Shipping & delivery page", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    clearNuxtData();
  });

  it("gives the flat delivery rate from the store's settings, and how long delivery takes", async () => {
    mockFetchRoutes({ "/settings/checkout": settings() });

    const wrapper = await mountShipping();
    const text = wrapper.text();

    expect(wrapper.find("h1").text()).toBe("Shipping & delivery");
    expect(wrapper.get("[data-delivery-charge]").text()).toBe(
      `Delivery is a flat ${rs("300.00")} per order, anywhere in Pakistan.`,
    );
    expect(text).toContain("3–5 working days");
    expect(text).toContain("Cash on delivery");
    expect(text).not.toContain("Free delivery on orders");
    expect(text).not.toContain("Cash on delivery is available on orders up to");
  });

  it("mentions free delivery and the cash-on-delivery limit when the store has them", async () => {
    mockFetchRoutes({
      "/settings/checkout": settings({
        freeShippingThreshold: "5000.00",
        cashOnDeliveryLimit: "50000.00",
      }),
    });

    const wrapper = await mountShipping();

    expect(wrapper.text()).toContain(`Free delivery on orders of ${rs("5000.00")} or more.`);
    expect(wrapper.text()).toContain(
      `Cash on delivery is available on orders up to ${rs("50000.00")}.`,
    );
  });

  it("says delivery is free when the store charges nothing", async () => {
    mockFetchRoutes({ "/settings/checkout": settings({ shippingFee: "0.00" }) });

    const wrapper = await mountShipping();

    expect(wrapper.get("[data-delivery-charge]").text()).toBe(
      "Delivery is free, anywhere in Pakistan.",
    );
  });

  it("still explains delivery when the charges can't be loaded", async () => {
    mockFetchRoutes({
      "/settings/checkout": () =>
        jsonResponse({ error: { code: "INTERNAL", message: "boom" } }, 500),
    });

    const wrapper = await mountShipping();

    expect(wrapper.get("[data-delivery-charge]").text()).toBe(
      "The delivery charge is shown in your cart and at checkout.",
    );
    expect(wrapper.text()).toContain("3–5 working days");
  });
});
