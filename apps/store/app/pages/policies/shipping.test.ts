import { mountSuspended } from "@nuxt/test-utils/runtime";
import { afterEach, describe, expect, it, vi } from "vitest";
import { clearNuxtData } from "#imports";
import { jsonResponse, mockFetchRoutes } from "../../test/mock-fetch";
import { formatMoney } from "../../utils/money";
import ShippingPage from "./shipping.vue";
import { flushPromises } from "@vue/test-utils";
import { STORE_CONTACT_ROUTE, expectSavedContact } from "../../test/store-contact";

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

/** The "at a glance" figures, as [label, value]. */
function glance(wrapper: Awaited<ReturnType<typeof mountShipping>>) {
  return wrapper
    .findAll("[data-glance] > div")
    .map((item) => [item.find("dt").text(), item.find("dd").text()]);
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

  it("opens with a band giving the title and when the policy was last updated", async () => {
    mockFetchRoutes({ "/settings/checkout": settings() });

    const wrapper = await mountShipping();

    const header = wrapper.get("[data-policy-hero]");
    expect(header.find("h1").text()).toBe("Shipping & delivery");
    expect(header.text()).toContain("Last updated 16 December 2026");
  });

  it("sums up the charge, the time and the payment at a glance", async () => {
    mockFetchRoutes({ "/settings/checkout": settings() });

    const wrapper = await mountShipping();

    expect(glance(wrapper)).toEqual([
      ["Delivery charge", rs("300.00")],
      ["Delivery time", "3–5 working days"],
      ["Payment", "Cash on delivery"],
    ]);
  });

  it("shows free delivery at a glance, and points to checkout when the charge can't load", async () => {
    mockFetchRoutes({ "/settings/checkout": settings({ shippingFee: "0.00" }) });
    expect(glance(await mountShipping())[0]).toEqual(["Delivery charge", "Free"]);

    clearNuxtData();
    mockFetchRoutes({
      "/settings/checkout": () =>
        jsonResponse({ error: { code: "INTERNAL", message: "boom" } }, 500),
    });
    expect(glance(await mountShipping())[0]).toEqual(["Delivery charge", "Shown at checkout"]);
  });

  it("walks through how an order gets delivered, step by step", async () => {
    mockFetchRoutes({ "/settings/checkout": settings() });

    const wrapper = await mountShipping();

    expect(wrapper.findAll("[data-delivery-steps] li h3").map((step) => step.text())).toEqual([
      "You place your order",
      "We confirm it",
      "We ship it",
      "You pay on delivery",
    ]);
    // A call, unless they're a returning customer with a good record.
    expect(wrapper.get("[data-delivery-steps] li:nth-child(2)").text()).toContain(
      "returning customers with a good record are confirmed straight away",
    );
  });

  it("ends with where to get help about a delivery", async () => {
    mockFetchRoutes({ "/settings/checkout": settings() });

    const wrapper = await mountShipping();

    const help = wrapper.get("[data-delivery-help]");
    expect(help.find("h2").text()).toBe("Questions about delivery?");
    expect(help.findAll("a").map((link) => [link.text(), link.attributes("href")])).toEqual([
      ["Track your order", "/track-order"],
      ["Delivery questions", "/faq#delivery"],
      ["Ask us on WhatsApp", "https://wa.me/923344695252"],
    ]);
  });

  it("shows the contact details saved in the admin", async () => {
    clearNuxtData("store-contact");
    mockFetchRoutes({ ...STORE_CONTACT_ROUTE });

    const wrapper = await mountSuspended(ShippingPage, { route: "/policies/shipping" });
    await flushPromises();

    expectSavedContact(wrapper, ["whatsapp", "hours"]);
    clearNuxtData("store-contact");
  });
});
