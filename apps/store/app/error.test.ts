import { mountSuspended } from "@nuxt/test-utils/runtime";
import { flushPromises } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createError } from "#imports";
import { jsonResponse, mockFetchRoutes } from "./test/mock-fetch";
import ErrorPage from "./error.vue";

const SIGNED_OUT = () =>
  jsonResponse({ error: { code: "UNAUTHORIZED", message: "No session" } }, 401);

async function mountError(statusCode: number) {
  mockFetchRoutes({
    "/auth/me": SIGNED_OUT,
    "/auth/refresh": SIGNED_OUT,
    "/cart": () =>
      jsonResponse({
        data: {
          id: null,
          items: [],
          subtotal: "0.00",
          shippingFee: "0.00",
          total: "0.00",
          freeShippingThreshold: null,
          currency: "PKR",
        },
      }),
  });
  const wrapper = await mountSuspended(ErrorPage, {
    props: { error: createError({ statusCode }) },
  });
  await flushPromises();
  return wrapper;
}

describe("Error page", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("keeps the store's header and footer, so a lost shopper can carry on", async () => {
    const wrapper = await mountError(404);

    expect(wrapper.find("header").exists()).toBe(true);
    expect(wrapper.find("footer").exists()).toBe(true);
  });

  it("says plainly that the page isn't there, and offers a search", async () => {
    const wrapper = await mountError(404);

    expect(wrapper.find("h1").text()).toBe("We can't find that page");
    expect(wrapper.text()).toContain("The link may be broken, or the page may have moved.");
    // A plain form: it works even before the page's JavaScript has loaded.
    const search = wrapper.get("main form[role=search]");
    expect(search.attributes()).toMatchObject({ action: "/products", method: "get" });
    expect(search.get("input").attributes()).toMatchObject({ name: "q", type: "search" });
  });

  it("points to the main places to go next", async () => {
    const wrapper = await mountError(404);

    const links = wrapper
      .findAll("main [data-next-steps] a")
      .map((link) => [link.text(), link.attributes("href")]);
    expect(links).toEqual([
      ["Home", "/"],
      ["All products", "/products"],
      ["Collections", "/collections"],
      ["Track order", "/track-order"],
      ["Contact us", "/contact"],
    ]);
  });

  it("says something went wrong for any other error, with a way back home", async () => {
    const wrapper = await mountError(500);

    expect(wrapper.find("h1").text()).toBe("Something went wrong");
    expect(wrapper.text()).toContain("Please try again in a moment.");
    expect(wrapper.get("main button[data-home]").text()).toBe("Back to the home page");
    expect(wrapper.find("main form[role=search]").exists()).toBe(false);
  });
});
