import { mountSuspended } from "@nuxt/test-utils/runtime";
import { flushPromises } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import { clearNuxtData, useRouter } from "#imports";
import { jsonResponse, mockFetchRoutes } from "./test/mock-fetch";
import App from "./app.vue";
import { STORE_CONTACT_ROUTE, expectSavedContact } from "./test/store-contact";

// Every App render now includes the catalog page (NuxtPage at "/"), so each
// test needs its endpoints too -- otherwise the page would quietly fall into
// its error state and hide a broken mock.
const CATALOG_ROUTES = {
  "/collections": () => jsonResponse({ data: { items: [], total: 0, page: 1, pageSize: 100 } }),
  "/products": () => jsonResponse({ data: { items: [], total: 0, page: 1, pageSize: 12 } }),
};

type Wrapper = Awaited<ReturnType<typeof mountSuspended>>;

/**
 * The account, wishlist and cart header links are icons: each shows an SVG
 * and no words, and is named for screen readers instead. Returns that name.
 */
function iconLink(wrapper: Wrapper, href: string): string | undefined {
  const link = wrapper.find(`header a[href='${href}']`);
  expect(link.find("svg[aria-hidden='true']").exists()).toBe(true);
  expect(link.text()).toBe("");
  return link.attributes("aria-label");
}

describe("App", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    clearNuxtData();
  });

  // Signing in and creating an account live on /account (see
  // pages/account.test.ts); the header only links there.
  it("brands the header with the Kiranabar logo linking home, and a Sign in link", async () => {
    mockFetchRoutes({
      ...CATALOG_ROUTES,
      "/auth/me": () =>
        jsonResponse({ error: { code: "UNAUTHORIZED", message: "No session" } }, 401),
      "/auth/refresh": () =>
        jsonResponse({ error: { code: "UNAUTHORIZED", message: "No session" } }, 401),
    });

    const wrapper = await mountSuspended(App, { route: "/" });
    await flushPromises();

    const logo = wrapper.find("header a[href='/'] img");
    expect(logo.attributes()).toMatchObject({ src: "/kiranabar.svg", alt: "Kiranabar" });
    // The old placeholder title and API status line are gone.
    expect(wrapper.find("header").text()).not.toContain("Web Store");
    expect(wrapper.find("header").text()).not.toContain("API status");
    expect(iconLink(wrapper, "/account")).toBe("Sign in");
    expect(wrapper.find("header input").exists()).toBe(false);
  });

  // The browser smoke tests wait for this to know the client app has mounted
  // (see apps/store/e2e) -- it replaced the old "API status" line as that signal.
  it("marks the app as hydrated once it has mounted in the browser", async () => {
    mockFetchRoutes({
      ...CATALOG_ROUTES,
      "/auth/me": () =>
        jsonResponse({ error: { code: "UNAUTHORIZED", message: "No session" } }, 401),
      "/auth/refresh": () =>
        jsonResponse({ error: { code: "UNAUTHORIZED", message: "No session" } }, 401),
    });

    const wrapper = await mountSuspended(App, { route: "/" });
    await flushPromises();

    expect(wrapper.find("[data-hydrated]").exists()).toBe(true);
  });

  it("links to the account instead when a session already exists", async () => {
    mockFetchRoutes({
      ...CATALOG_ROUTES,
      "/auth/me": () =>
        jsonResponse({
          data: {
            user: { id: "1", email: "existing@example.com", role: "CUSTOMER", createdAt: "now" },
          },
        }),
    });

    const wrapper = await mountSuspended(App, { route: "/" });
    await flushPromises();

    // Signed in, the person icon opens the account menu (see AccountMenu.test.ts).
    expect(wrapper.find("header button[aria-label='Account']").exists()).toBe(true);
    expect(wrapper.text()).not.toContain("Sign in");
  });

  it("shows the landing page at /, with the catalog a click away", async () => {
    mockFetchRoutes({
      ...CATALOG_ROUTES,
      "/auth/me": () =>
        jsonResponse({ error: { code: "UNAUTHORIZED", message: "No session" } }, 401),
      "/auth/refresh": () =>
        jsonResponse({ error: { code: "UNAUTHORIZED", message: "No session" } }, 401),
    });

    const wrapper = await mountSuspended(App, { route: "/" });
    await flushPromises();

    expect(wrapper.findAll("h1").map((heading) => heading.text())).toContain(
      "Everything you need, all in one place",
    );
    expect(wrapper.find("header a[href='/products']").text()).toBe("Products");
  });

  it("ends every page with a footer: contact details, shop, help, account and policies", async () => {
    mockFetchRoutes({
      ...CATALOG_ROUTES,
      "/auth/me": () =>
        jsonResponse({ error: { code: "UNAUTHORIZED", message: "No session" } }, 401),
      "/auth/refresh": () =>
        jsonResponse({ error: { code: "UNAUTHORIZED", message: "No session" } }, 401),
    });

    const wrapper = await mountSuspended(App, { route: "/" });
    await flushPromises();

    const footer = wrapper.find("footer");
    // The logo, in the brand colour.
    const logo = footer.get("svg[role=img][aria-label=Kiranabar]");
    expect(logo.classes()).toContain("text-primary");
    expect(
      footer
        .findAll("[data-footer-promise]")
        .map((promise) => promise.findAll("span.block").map((line) => line.text())),
    ).toEqual([
      ["Cash on delivery", "Pay when your order arrives"],
      ["Delivery across Pakistan", "In 3–5 working days"],
      ["7-day returns", "On unused items"],
    ]);
    expect(footer.findAll("a").map((link) => [link.text(), link.attributes("href")])).toEqual([
      ["WhatsApp us", "https://wa.me/923344695252"],
      ["+92 334 4695252", "tel:+923344695252"],
      ["kiranabarofficial@gmail.com", "mailto:kiranabarofficial@gmail.com"],
      ["All products", "/products"],
      ["Collections", "/collections"],
      ["New arrivals", "/products?filter=new"],
      ["Clearance sale", "/products?filter=sale"],
      ["Cart", "/cart"],
      ["Track order", "/track-order"],
      ["Contact us", "/contact"],
      ["FAQ", "/faq"],
      ["Shipping & delivery", "/policies/shipping"],
      ["Returns & exchanges", "/policies/returns"],
      ["Account", "/account"],
      ["My orders", "/orders"],
      ["Wishlist", "/wishlist"],
      ["About us", "/about"],
      ["Privacy policy", "/policies/privacy"],
      ["Terms & conditions", "/policies/terms"],
    ]);
    expect(footer.text()).toContain(`© ${new Date().getFullYear()} Kiranabar`);
  });

  it("links to the cart from the header", async () => {
    mockFetchRoutes({
      ...CATALOG_ROUTES,
      "/auth/me": () =>
        jsonResponse({ error: { code: "UNAUTHORIZED", message: "No session" } }, 401),
    });

    const wrapper = await mountSuspended(App, { route: "/" });
    await flushPromises();

    expect(iconLink(wrapper, "/cart")).toBe("Cart");
  });

  it("links to the wishlist from the header", async () => {
    mockFetchRoutes({
      ...CATALOG_ROUTES,
      "/auth/me": () =>
        jsonResponse({ error: { code: "UNAUTHORIZED", message: "No session" } }, 401),
    });

    const wrapper = await mountSuspended(App, { route: "/" });
    await flushPromises();

    expect(iconLink(wrapper, "/wishlist")).toBe("Wishlist");
  });

  it("has a main menu of Home, Collections, New arrivals, Products and Clearance sale", async () => {
    mockFetchRoutes({
      ...CATALOG_ROUTES,
      "/auth/me": () =>
        jsonResponse({ error: { code: "UNAUTHORIZED", message: "No session" } }, 401),
    });

    const wrapper = await mountSuspended(App, { route: "/" });
    await flushPromises();

    const menu = wrapper.get("header nav[aria-label='Main']");
    expect(menu.findAll("a").map((link) => [link.text(), link.attributes("href")])).toEqual([
      ["Home", "/"],
      ["Collections", "/collections"],
      ["New arrivals", "/products?filter=new"],
      ["Products", "/products"],
      ["Clearance sale", "/products?filter=sale"],
    ]);
  });

  it("marks only the current menu item, telling the views of /products apart", async () => {
    mockFetchRoutes({
      ...CATALOG_ROUTES,
      "/auth/me": () =>
        jsonResponse({ error: { code: "UNAUTHORIZED", message: "No session" } }, 401),
    });

    const wrapper = await mountSuspended(App, { route: "/products?filter=sale" });
    await flushPromises();

    const menu = wrapper.get("header nav[aria-label='Main']");
    const current = menu.findAll("a").filter((link) => link.attributes("aria-current"));
    expect(current.map((link) => [link.text(), link.attributes("aria-current")])).toEqual([
      ["Clearance sale", "page"],
    ]);
    expect(current[0]!.classes()).toContain("text-primary");
    expect(menu.get("a[href='/products']").classes()).not.toContain("text-primary");
  });

  it("keeps the account, wishlist and cart icons after the menu, in that order", async () => {
    mockFetchRoutes({
      ...CATALOG_ROUTES,
      "/auth/me": () =>
        jsonResponse({ error: { code: "UNAUTHORIZED", message: "No session" } }, 401),
    });

    const wrapper = await mountSuspended(App, { route: "/" });
    await flushPromises();

    const icons = wrapper.get("header [data-header-icons]");
    expect(icons.findAll("a").map((link) => link.attributes("href"))).toEqual([
      "/account",
      "/wishlist",
      "/cart",
    ]);
  });

  it("opens the menu from a Menu button on small screens, and closes it on navigating", async () => {
    mockFetchRoutes({
      ...CATALOG_ROUTES,
      "/auth/me": () =>
        jsonResponse({ error: { code: "UNAUTHORIZED", message: "No session" } }, 401),
    });

    const wrapper = await mountSuspended(App, { route: "/" });
    await flushPromises();
    const toggle = wrapper.get("header button[aria-label='Menu']");
    expect(toggle.attributes("aria-expanded")).toBe("false");
    expect(wrapper.find("#mobile-menu").exists()).toBe(false);

    await toggle.trigger("click");

    expect(toggle.attributes("aria-expanded")).toBe("true");
    const menu = wrapper.get("#mobile-menu");
    expect(menu.findAll("a").map((link) => link.text())).toEqual([
      "Home",
      "Collections",
      "New arrivals",
      "Products",
      "Clearance sale",
    ]);

    await useRouter().push("/collections");
    await flushPromises();
    expect(wrapper.find("#mobile-menu").exists()).toBe(false);
  });

  // My orders lives in the account menu now (see AccountMenu.test.ts).
  it("has no My orders link in the header bar, signed in or not", async () => {
    mockFetchRoutes({
      ...CATALOG_ROUTES,
      "/auth/me": () =>
        jsonResponse({
          data: {
            user: { id: "1", email: "jane@example.com", role: "CUSTOMER", createdAt: "now" },
          },
        }),
    });
    const wrapper = await mountSuspended(App, { route: "/" });
    await flushPromises();

    expect(wrapper.find("header a[href='/orders']").exists()).toBe(false);
  });

  it("gives the contact details saved in the admin in the footer", async () => {
    mockFetchRoutes({
      ...CATALOG_ROUTES,
      ...STORE_CONTACT_ROUTE,
      "/auth/me": () =>
        jsonResponse({ error: { code: "UNAUTHORIZED", message: "No session" } }, 401),
      "/auth/refresh": () =>
        jsonResponse({ error: { code: "UNAUTHORIZED", message: "No session" } }, 401),
    });

    const wrapper = await mountSuspended(App, { route: "/" });
    await flushPromises();

    expectSavedContact(wrapper.get("footer"), ["whatsapp", "phone", "email", "hours"]);
  });
});
