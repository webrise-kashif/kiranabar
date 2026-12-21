import type { Order, PaginatedResult, PublicUser } from "@kiranabar/types";
import { mountSuspended } from "@nuxt/test-utils/runtime";
import { flushPromises, type VueWrapper } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import { clearNuxtData, useRouter, useState } from "#imports";
import { jsonResponse, mockFetchRoutes, requestedUrls } from "../test/mock-fetch";
import { formatMoney } from "../utils/money";
import AccountPage from "./account.vue";

const USER: PublicUser = {
  id: "u1",
  email: "jane@example.com",
  role: "CUSTOMER",
  // Midday UTC, so the displayed date is the same in any test timezone.
  createdAt: "2026-01-15T12:00:00.000Z",
};

const SIGNED_OUT = () =>
  jsonResponse({ error: { code: "UNAUTHORIZED", message: "No session" } }, 401);
const SIGNED_IN = () => jsonResponse({ data: { user: USER } });
// The API client tries one token refresh after a 401 before giving up.
const NO_REFRESH = () =>
  jsonResponse({ error: { code: "UNAUTHORIZED", message: "No session" } }, 401);

function order(overrides: Partial<Order> = {}): Order {
  return {
    id: "01a1b2c3-0000-7000-8000-00000000abcd",
    status: "SHIPPED",
    autoConfirmed: false,
    paymentMethod: "CASH_ON_DELIVERY",
    paymentStatus: "UNPAID",
    items: [],
    subtotal: "1850.00",
    shippingFee: "300.00",
    total: "2150.00",
    currency: "PKR",
    refundedTotal: "0.00",
    refunds: [],
    email: "jane@example.com",
    isGuest: false,
    shippingAddress: {
      recipientName: "Jane Doe",
      line1: "12 Mall Road",
      line2: null,
      city: "Lahore",
      state: "Punjab",
      postalCode: null,
      country: "PK",
      phone: "+923001234567",
    },
    billingAddress: null,
    createdAt: "2026-01-15T12:00:00.000Z",
    updatedAt: "2026-01-15T12:00:00.000Z",
    ...overrides,
  };
}

const ordersPage = (items: Order[]): { data: PaginatedResult<Order> } => ({
  data: { items, total: items.length, page: 1, pageSize: 3 },
});
const NO_ORDERS = () => jsonResponse(ordersPage([]));

/** The Sign in / Create account tab. */
function tab(wrapper: VueWrapper, name: string) {
  const match = wrapper.findAll("[role=tab]").find((candidate) => candidate.text() === name);
  if (!match) throw new Error(`No "${name}" tab`);
  return match;
}

async function mountAccount(path = "/account") {
  const wrapper = await mountSuspended(AccountPage, { route: path });
  await flushPromises();
  return wrapper;
}

/** The input the <label> whose text starts with `label` belongs to (inside it, or by `for`). */
function field(wrapper: VueWrapper, label: string) {
  const match = wrapper.findAll("label").find((candidate) => candidate.text().startsWith(label));
  if (!match) throw new Error(`No field labelled "${label}"`);
  const target = match.attributes("for");
  return target ? wrapper.get(`#${target}`) : match.find("input");
}

async function submit(wrapper: VueWrapper, email: string, password: string) {
  await field(wrapper, "Email").setValue(email);
  await field(wrapper, "Password").setValue(password);
  await wrapper.find("form").trigger("submit");
  await flushPromises();
}

describe("Account page", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    clearNuxtData();
    useState<PublicUser | null>("auth-user").value = null;
  });

  describe("signed out", () => {
    it("shows a sign-in form, with tabs to switch to creating an account", async () => {
      mockFetchRoutes({ "/auth/me": SIGNED_OUT, "/auth/refresh": NO_REFRESH });
      const wrapper = await mountAccount();

      expect(wrapper.find("h1").text()).toBe("Sign in");
      expect(tab(wrapper, "Sign in").attributes("aria-selected")).toBe("true");
      expect(tab(wrapper, "Create account").attributes("aria-selected")).toBe("false");
      expect(wrapper.find("button[type=submit]").text()).toBe("Sign in");

      await tab(wrapper, "Create account").trigger("click");

      expect(wrapper.find("h1").text()).toBe("Create an account");
      expect(tab(wrapper, "Create account").attributes("aria-selected")).toBe("true");
      expect(wrapper.find("button[type=submit]").text()).toBe("Create account");
    });

    it("offers a way back in when the password is forgotten, only when signing in", async () => {
      mockFetchRoutes({ "/auth/me": SIGNED_OUT, "/auth/refresh": NO_REFRESH });
      const wrapper = await mountAccount();

      const forgot = wrapper.find("a[href='/forgot-password']");
      expect(forgot.text()).toBe("Forgot password?");

      await tab(wrapper, "Create account").trigger("click");

      expect(wrapper.find("a[href='/forgot-password']").exists()).toBe(false);
    });

    it("says what an account is for", async () => {
      mockFetchRoutes({ "/auth/me": SIGNED_OUT, "/auth/refresh": NO_REFRESH });
      const wrapper = await mountAccount();

      const reasons = wrapper.findAll("[data-account-benefits] li").map((item) => item.text());
      expect(reasons).toEqual([
        "Track your orders and their delivery",
        "Keep your wishlist on every device",
        "Review the products you've bought",
      ]);
    });

    it("lets the shopper see the password they're typing", async () => {
      mockFetchRoutes({ "/auth/me": SIGNED_OUT, "/auth/refresh": NO_REFRESH });
      const wrapper = await mountAccount();
      const toggle = wrapper.get("button[aria-controls=account-password]");

      expect(field(wrapper, "Password").attributes("type")).toBe("password");
      expect(toggle.text()).toBe("Show");

      await toggle.trigger("click");

      expect(field(wrapper, "Password").attributes("type")).toBe("text");
      expect(toggle.text()).toBe("Hide");
      expect(toggle.attributes("aria-pressed")).toBe("true");
    });

    it("signs in (email normalized) and then shows the account", async () => {
      let body: unknown;
      mockFetchRoutes({
        "/auth/me": SIGNED_OUT,
        "/auth/refresh": NO_REFRESH,
        "/auth/login": (_url, init) => {
          body = JSON.parse(init?.body as string);
          return jsonResponse({ data: { user: USER } });
        },
        "/orders": NO_ORDERS,
      });
      const wrapper = await mountAccount();

      await submit(wrapper, "  Jane@Example.com ", "correct horse");

      expect(body).toEqual({ email: "jane@example.com", password: "correct horse" });
      expect(wrapper.find("h1").text()).toBe("My account");
      expect(wrapper.text()).toContain("jane@example.com");
    });

    it("shows each invalid field's message and sends nothing", async () => {
      const fetchMock = mockFetchRoutes({ "/auth/me": SIGNED_OUT, "/auth/refresh": NO_REFRESH });
      const wrapper = await mountAccount();

      await submit(wrapper, "not-an-email", "");

      expect(field(wrapper, "Email").attributes("aria-invalid")).toBe("true");
      expect(wrapper.text()).toContain("Enter a valid email address");
      expect(wrapper.text()).toContain("Password is required");
      expect(fetchMock.mock.calls.some(([input]) => String(input).includes("/auth/login"))).toBe(
        false,
      );
    });

    it("shows the API's message when the credentials are wrong", async () => {
      mockFetchRoutes({
        "/auth/me": SIGNED_OUT,
        "/auth/refresh": NO_REFRESH,
        "/auth/login": () =>
          jsonResponse(
            { error: { code: "UNAUTHORIZED", message: "Invalid email or password" } },
            401,
          ),
      });
      const wrapper = await mountAccount();

      await submit(wrapper, "jane@example.com", "wrong password");

      expect(wrapper.find("[role=alert]").text()).toBe("Invalid email or password");
      expect(wrapper.find("h1").text()).toBe("Sign in");
    });

    it("creates an account, holding new passwords to the registration rules", async () => {
      let body: unknown;
      const fetchMock = mockFetchRoutes({
        "/auth/me": SIGNED_OUT,
        "/auth/refresh": NO_REFRESH,
        "/auth/register": (_url, init) => {
          body = JSON.parse(init?.body as string);
          return jsonResponse({ data: { user: USER } }, 201);
        },
        "/orders": NO_ORDERS,
      });
      const wrapper = await mountAccount();
      await tab(wrapper, "Create account").trigger("click");

      await submit(wrapper, "jane@example.com", "short");
      expect(wrapper.text()).toContain("Password must be at least 8 characters");
      expect(fetchMock.mock.calls.some(([input]) => String(input).includes("/auth/register"))).toBe(
        false,
      );

      await submit(wrapper, "jane@example.com", "correct horse battery");
      expect(body).toEqual({ email: "jane@example.com", password: "correct horse battery" });
      expect(wrapper.find("h1").text()).toBe("My account");
    });

    it("shows the API's message when the email is already registered", async () => {
      mockFetchRoutes({
        "/auth/me": SIGNED_OUT,
        "/auth/refresh": NO_REFRESH,
        "/auth/register": () =>
          jsonResponse(
            { error: { code: "CONFLICT", message: "An account with this email already exists" } },
            409,
          ),
      });
      const wrapper = await mountAccount();
      await tab(wrapper, "Create account").trigger("click");

      await submit(wrapper, "jane@example.com", "correct horse battery");

      expect(wrapper.find("[role=alert]").text()).toBe("An account with this email already exists");
    });
  });

  describe("signed in", () => {
    it("shows the account details, and logs out", async () => {
      let loggedOut = false;
      mockFetchRoutes({
        "/auth/me": SIGNED_IN,
        "/orders": NO_ORDERS,
        "/auth/logout": () => {
          loggedOut = true;
          return jsonResponse({ data: { success: true } });
        },
      });
      const wrapper = await mountAccount();

      expect(wrapper.find("h1").text()).toBe("My account");
      expect(wrapper.text()).toContain("jane@example.com");
      expect(wrapper.text()).toContain("Customer since Jan 15, 2026");

      await wrapper.find("button[data-log-out]").trigger("click");
      await flushPromises();

      expect(loggedOut).toBe(true);
      expect(wrapper.find("h1").text()).toBe("Sign in");
    });

    it("lists the three most recent orders, each linking to its details", async () => {
      const fetchMock = mockFetchRoutes({
        "/auth/me": SIGNED_IN,
        "/orders": () =>
          jsonResponse(
            ordersPage([
              order(),
              order({
                id: "01a1b2c3-0000-7000-8000-0000000000ff",
                status: "DELIVERED",
                total: "4800.00",
              }),
            ]),
          ),
      });

      const wrapper = await mountAccount();

      const query = requestedUrls(fetchMock, "/orders")[0]?.searchParams;
      expect(query?.get("page")).toBe("1");
      expect(query?.get("pageSize")).toBe("3");
      const rows = wrapper.findAll("[data-recent-order]");
      expect(rows).toHaveLength(2);
      expect(rows[0]!.attributes("href")).toBe("/orders/01a1b2c3-0000-7000-8000-00000000abcd");
      expect(rows[0]!.text()).toContain("#0000ABCD");
      expect(rows[0]!.text()).toContain("Jan 15, 2026");
      expect(rows[0]!.text()).toContain("Shipped");
      expect(rows[0]!.text()).toContain(formatMoney("2150.00", "PKR"));
      expect(rows[1]!.text()).toContain("Delivered");
      expect(wrapper.get("a[data-all-orders]").attributes("href")).toBe("/orders");
    });

    it("invites a shopper with no orders yet to start shopping", async () => {
      mockFetchRoutes({ "/auth/me": SIGNED_IN, "/orders": NO_ORDERS });

      const wrapper = await mountAccount();

      expect(wrapper.text()).toContain("You haven't placed any orders yet.");
      expect(wrapper.get("a[data-start-shopping]").attributes("href")).toBe("/products");
      expect(wrapper.find("[data-recent-order]").exists()).toBe(false);
    });

    it("says so when recent orders can't be loaded, keeping the rest of the page", async () => {
      mockFetchRoutes({
        "/auth/me": SIGNED_IN,
        "/orders": () => jsonResponse({ error: { code: "INTERNAL", message: "boom" } }, 500),
      });

      const wrapper = await mountAccount();

      expect(wrapper.find("[role=alert]").text()).toBe("We couldn't load your recent orders.");
      expect(wrapper.find("h1").text()).toBe("My account");
    });

    it("links to orders and the wishlist", async () => {
      mockFetchRoutes({ "/auth/me": SIGNED_IN, "/orders": NO_ORDERS });

      const wrapper = await mountAccount();

      const links = wrapper
        .findAll("[data-account-links] a")
        .map((link) => [link.find("[data-link-title]").text(), link.attributes("href")]);
      expect(links).toEqual([
        ["My orders", "/orders"],
        ["Wishlist", "/wishlist"],
        ["Continue shopping", "/products"],
      ]);
    });
  });

  describe("returning after sign-in", () => {
    function mockLogin() {
      mockFetchRoutes({
        "/auth/me": SIGNED_OUT,
        "/auth/refresh": NO_REFRESH,
        "/auth/login": () => jsonResponse({ data: { user: USER } }),
        "/orders": NO_ORDERS,
      });
    }

    it("goes back to the page that asked for sign-in", async () => {
      mockLogin();
      const wrapper = await mountAccount("/account?redirect=/checkout");

      await submit(wrapper, "jane@example.com", "correct horse");

      await vi.waitFor(() => expect(useRouter().currentRoute.value.path).toBe("/checkout"));
    });

    it.each(["https://evil.example/phish", "//evil.example/phish"])(
      "ignores a redirect that leaves the store (%s)",
      async (target) => {
        mockLogin();
        const wrapper = await mountAccount(`/account?redirect=${encodeURIComponent(target)}`);

        await submit(wrapper, "jane@example.com", "correct horse");

        expect(useRouter().currentRoute.value.path).toBe("/account");
        expect(wrapper.find("h1").text()).toBe("My account");
      },
    );
  });
});
