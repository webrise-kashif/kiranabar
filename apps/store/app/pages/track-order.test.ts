import type { OrderTracking } from "@kiranabar/types";
import { mountSuspended } from "@nuxt/test-utils/runtime";
import { flushPromises, type VueWrapper } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import { clearNuxtData } from "#imports";
import { jsonResponse, mockFetchRoutes, requestedUrls } from "../test/mock-fetch";
import { formatMoney } from "../utils/money";
import TrackOrderPage from "./track-order.vue";
import { STORE_CONTACT_ROUTE, expectSavedContact } from "../test/store-contact";

const TRACKING: OrderTracking = {
  reference: "#1A2B3C4D",
  status: "SHIPPED",
  paymentMethod: "CASH_ON_DELIVERY",
  paymentStatus: "UNPAID",
  items: [
    { productName: "Steel Pot", variantAttributes: null, quantity: 2 },
    { productName: "Hoodie", variantAttributes: { color: "Red", size: "M" }, quantity: 1 },
  ],
  total: "4150.00",
  refundedTotal: "0.00",
  currency: "PKR",
  city: "Lahore",
  createdAt: "2026-12-01T12:00:00.000Z",
  updatedAt: "2026-12-03T12:00:00.000Z",
};

function field(wrapper: VueWrapper, label: string) {
  const match = wrapper.findAll("label").find((candidate) => candidate.text().startsWith(label));
  if (!match) throw new Error(`No field labelled "${label}"`);
  return match.find("input");
}

async function track(wrapper: VueWrapper, reference: string, phone: string) {
  await field(wrapper, "Order number").setValue(reference);
  await field(wrapper, "Mobile number").setValue(phone);
  await wrapper.find("form").trigger("submit");
  await flushPromises();
}

async function mountPage(path = "/track-order") {
  const wrapper = await mountSuspended(TrackOrderPage, { route: path });
  await flushPromises();
  return wrapper;
}

describe("Track your order page", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    clearNuxtData();
  });

  it("asks for the order number and the mobile number used to order", async () => {
    const wrapper = await mountPage();

    expect(wrapper.find("h1").text()).toBe("Track your order");
    expect(field(wrapper, "Order number").attributes("placeholder")).toBe("#1A2B3C4D");
    const mobile = field(wrapper, "Mobile number");
    expect(mobile.attributes("type")).toBe("tel");
    expect(wrapper.get(`#${mobile.attributes("aria-describedby")}`).text()).toBe("+92");
  });

  it("fills in the order number from a link", async () => {
    const wrapper = await mountPage("/track-order?order=%231A2B3C4D");

    expect((field(wrapper, "Order number").element as HTMLInputElement).value).toBe("#1A2B3C4D");
  });

  it("shows what's wrong with the form, and sends nothing", async () => {
    const fetchMock = mockFetchRoutes({});
    const wrapper = await mountPage();

    await track(wrapper, "12", "5");

    expect(wrapper.text()).toContain("Enter your order number, e.g. #1A2B3C4D");
    expect(wrapper.text()).toContain("Enter a Pakistani mobile number, e.g. 300 1234567");
    expect(field(wrapper, "Order number").attributes("aria-invalid")).toBe("true");
    expect(requestedUrls(fetchMock, "/orders/track")).toHaveLength(0);
  });

  it("shows the order's progress and contents", async () => {
    let body: unknown;
    let method: string | undefined;
    mockFetchRoutes({
      "/orders/track": (_url, init) => {
        method = init?.method;
        body = JSON.parse(init?.body as string);
        return jsonResponse({ data: TRACKING });
      },
    });
    const wrapper = await mountPage();

    await track(wrapper, "#1a2b3c4d", "300 1234567");

    expect(method).toBe("POST");
    expect(body).toEqual({ reference: "1a2b3c4d", phone: "+923001234567" });
    const result = wrapper.get("[data-tracking]");
    expect(result.get("h2").text()).toBe("Order #1A2B3C4D");
    expect(result.text()).toContain("Placed Dec 1, 2026 · Delivering to Lahore");
    expect(
      result
        .findAll("[data-progress] li")
        .map((step) => [step.get("[data-step-label]").text(), step.attributes("data-state")]),
    ).toEqual([
      ["Placed", "done"],
      ["Confirmed", "done"],
      ["Shipped", "current"],
      ["Delivered", "upcoming"],
    ]);
    expect(result.findAll("[data-tracking-item]").map((item) => item.text())).toEqual([
      "Steel Pot × 2",
      "Hoodie (Color: Red · Size: M) × 1",
    ]);
    expect(result.get("[data-total]").text()).toBe(formatMoney("4150.00", "PKR"));
    expect(result.text()).toContain(
      `Cash on delivery · Pay ${formatMoney("4150.00", "PKR")} when it arrives`,
    );
    expect(result.get("a[data-order-help]").attributes("href")).toBe(
      `https://wa.me/923344695252?text=${encodeURIComponent("Hi, I have a question about order #1A2B3C4D")}`,
    );
  });

  it("says plainly when an order was cancelled or returned, instead of a progress bar", async () => {
    mockFetchRoutes({
      "/orders/track": () => jsonResponse({ data: { ...TRACKING, status: "CANCELLED" } }),
    });
    const wrapper = await mountPage();

    await track(wrapper, "#1A2B3C4D", "300 1234567");

    expect(wrapper.find("[data-progress]").exists()).toBe(false);
    expect(wrapper.get("[data-tracking]").text()).toContain("This order was cancelled.");
  });

  it("shows a delivered order as paid", async () => {
    mockFetchRoutes({
      "/orders/track": () =>
        jsonResponse({ data: { ...TRACKING, status: "DELIVERED", paymentStatus: "PAID" } }),
    });
    const wrapper = await mountPage();

    await track(wrapper, "#1A2B3C4D", "300 1234567");

    const steps = wrapper
      .findAll("[data-progress] li")
      .map((step) => step.attributes("data-state"));
    expect(steps).toEqual(["done", "done", "done", "done"]);
    expect(wrapper.get("[data-tracking]").text()).toContain("Cash on delivery · Paid");
  });

  it("passes on the API's answer when nothing matches", async () => {
    const message = "We couldn't find an order with that number and mobile number.";
    mockFetchRoutes({
      "/orders/track": () => jsonResponse({ error: { code: "NOT_FOUND", message } }, 404),
    });
    const wrapper = await mountPage();

    await track(wrapper, "#1A2B3C4D", "300 1234567");

    expect(wrapper.get("[role=alert]").text()).toBe(message);
    expect(wrapper.find("[data-tracking]").exists()).toBe(false);
  });

  it("opens with a band, the form just below it", async () => {
    const wrapper = await mountPage();

    const header = wrapper.get("[data-track-hero]");
    expect(header.find("h1").text()).toBe("Track your order");
    expect(header.text()).toContain("No account needed.");
  });

  it("says where to find the order number, until an order is found", async () => {
    mockFetchRoutes({ "/orders/track": () => jsonResponse({ data: TRACKING }) });
    const wrapper = await mountPage();

    const help = wrapper.get("[data-find-number]");
    expect(help.find("h2").text()).toBe("Where's my order number?");
    expect(help.findAll("h3").map((tip) => tip.text())).toEqual([
      "In your confirmation email",
      "In My orders",
      "Can't find it?",
    ]);
    expect(help.text()).toContain("“We've received your order #1A2B3C4D”");
    expect(help.findAll("a").map((link) => [link.text(), link.attributes("href")])).toEqual([
      ["My orders", "/orders"],
      ["Ask us on WhatsApp", "https://wa.me/923344695252"],
    ]);

    await track(wrapper, "#1A2B3C4D", "300 1234567");

    expect(wrapper.find("[data-find-number]").exists()).toBe(false);
  });

  it.each([
    ["PLACED", "We've got your order", "We'll call your mobile number to confirm it soon."],
    ["CONFIRMED", "Confirmed and being packed", "We'll email you when it's on its way."],
    ["SHIPPED", "On its way to Lahore", "Usually 3–5 working days from when you ordered."],
    ["DELIVERED", "Delivered", "We hope you love it."],
  ] as const)(
    "says in words where a %s order is, and what comes next",
    async (status, headline, next) => {
      mockFetchRoutes({
        "/orders/track": () => jsonResponse({ data: { ...TRACKING, status } }),
      });
      const wrapper = await mountPage();

      await track(wrapper, "#1A2B3C4D", "300 1234567");

      const status_ = wrapper.get("[data-tracking] [data-status-headline]");
      expect(status_.find("p:first-child").text()).toBe(headline);
      expect(status_.text()).toContain(next);
    },
  );

  it("fills the line between the steps up to where the order is", async () => {
    mockFetchRoutes({ "/orders/track": () => jsonResponse({ data: TRACKING }) });
    const wrapper = await mountPage();

    await track(wrapper, "#1A2B3C4D", "300 1234567");

    // Shipped: two of the three gaps between the four steps are done.
    expect(wrapper.get("[data-progress-line]").attributes("data-filled")).toBe("2");
  });

  it("links to the WhatsApp number saved in the admin, before and after tracking", async () => {
    mockFetchRoutes({
      ...STORE_CONTACT_ROUTE,
      "/orders/track": () => jsonResponse({ data: TRACKING }),
    });
    const wrapper = await mountPage();
    expectSavedContact(wrapper, ["whatsapp"]);

    await track(wrapper, "#1A2B3C4D", "300 1234567");

    expectSavedContact(wrapper, ["whatsapp"]);
  });

  it("says how much has been paid back, once anything has", async () => {
    mockFetchRoutes({
      "/orders/track": () =>
        jsonResponse({ data: { ...TRACKING, status: "DELIVERED", refundedTotal: "1500.00" } }),
    });
    const wrapper = await mountPage();

    await track(wrapper, "#1A2B3C4D", "300 1234567");

    // The label on the left, the amount on the right.
    expect(
      wrapper
        .get("[data-refunded]")
        .findAll("span")
        .map((part) => part.text()),
    ).toEqual(["Refunded", `−${formatMoney("1500.00", "PKR")}`]);
  });

  it("says nothing about refunds when there are none", async () => {
    mockFetchRoutes({ "/orders/track": () => jsonResponse({ data: TRACKING }) });
    const wrapper = await mountPage();

    await track(wrapper, "#1A2B3C4D", "300 1234567");

    expect(wrapper.find("[data-tracking]").exists()).toBe(true);
    expect(wrapper.find("[data-refunded]").exists()).toBe(false);
  });
});
