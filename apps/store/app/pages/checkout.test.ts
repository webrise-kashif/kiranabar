import type { Cart, CartItem, PlacedOrder, PublicUser } from "@kiranabar/types";
import { mountSuspended } from "@nuxt/test-utils/runtime";
import { flushPromises, type VueWrapper } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import { clearNuxtData, useRouter, useState } from "#imports";
import { jsonResponse, mockFetchRoutes, requestedUrls } from "../test/mock-fetch";
import { formatMoney } from "../utils/money";
import CheckoutPage from "./checkout.vue";

const USER: PublicUser = {
  id: "u1",
  email: "jane@example.com",
  role: "CUSTOMER",
  createdAt: "2026-01-01T00:00:00.000Z",
};

const LINE: CartItem = {
  productId: "p1",
  product: {
    id: "p1",
    name: "Gold Bangle",
    slug: "gold-bangle",
    price: "1200.00",
    salePrice: null,
    currency: "PKR",
    status: "ACTIVE",
    image: null,
  },
  variantId: null,
  variant: null,
  quantity: 2,
  unitPrice: "1200.00",
  lineTotal: "2400.00",
};

function cart(overrides: Partial<Cart> = {}): { data: Cart } {
  return {
    data: {
      id: "cart1",
      items: [LINE],
      subtotal: "2400.00",
      shippingFee: "250.00",
      total: "2650.00",
      freeShippingThreshold: "5000.00",
      currency: "PKR",
      ...overrides,
    },
  };
}

const SIGNED_OUT = () =>
  jsonResponse({ error: { code: "UNAUTHORIZED", message: "No session" } }, 401);
const SIGNED_IN = () => jsonResponse({ data: { user: USER } });

/** The input, select or textarea inside the <label> whose text starts with `label`. */
function field(wrapper: VueWrapper, label: string) {
  const match = wrapper.findAll("label").find((candidate) => candidate.text().startsWith(label));
  if (!match) throw new Error(`No field labelled "${label}"`);
  return match.find("input, select, textarea");
}

/** Like `field`, but only inside the billing address form. */
function billingField(wrapper: VueWrapper, label: string) {
  const match = wrapper
    .get("[data-billing-address]")
    .findAll("label")
    .find((candidate) => candidate.text().startsWith(label));
  if (!match) throw new Error(`No billing field labelled "${label}"`);
  return match.find("input, select, textarea");
}

async function fillAddress(wrapper: VueWrapper) {
  await field(wrapper, "Full name").setValue("Ayesha Khan");
  await field(wrapper, "Mobile number").setValue("300 1234567");
  await field(wrapper, "Address").setValue("House 12, Street 4, Gulberg III");
  await field(wrapper, "City").setValue("Lahore");
  await field(wrapper, "Province").setValue("Punjab");
}

const ORDER: PlacedOrder = {
  id: "o1",
  status: "PLACED",
  autoConfirmed: false,
  paymentMethod: "CASH_ON_DELIVERY",
  paymentStatus: "UNPAID",
  items: [],
  subtotal: "2400.00",
  shippingFee: "250.00",
  total: "2650.00",
  currency: "PKR",
  refundedTotal: "0.00",
  refunds: [],
  email: "ayesha@example.com",
  isGuest: true,
  shippingAddress: {
    recipientName: "Ayesha Khan",
    line1: "House 12, Street 4, Gulberg III",
    line2: null,
    city: "Lahore",
    state: "Punjab",
    postalCode: null,
    country: "PK",
    phone: "+923001234567",
  },
  billingAddress: null,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

const mounted: VueWrapper[] = [];

async function mountCheckout() {
  const wrapper = await mountSuspended(CheckoutPage, { route: "/checkout" });
  // Unmounted after each test, or earlier pages would also react to a later
  // test's sign-in (and reload their carts).
  mounted.push(wrapper);
  await flushPromises();
  return wrapper;
}

const rs = (amount: string) => formatMoney(amount, "PKR");

describe("Checkout page", () => {
  afterEach(() => {
    for (const wrapper of mounted.splice(0)) wrapper.unmount();
    vi.unstubAllGlobals();
    clearNuxtData();
    // The signed-in user is shared state (useAuth) -- reset it between tests.
    useState<PublicUser | null>("auth-user").value = null;
    localStorage.clear();
  });

  it("lets a guest check out without an account, asking for their email", async () => {
    mockFetchRoutes({ "/auth/me": SIGNED_OUT, "/cart": () => jsonResponse(cart()) });

    const wrapper = await mountCheckout();

    expect(wrapper.find("form").exists()).toBe(true);
    expect(field(wrapper, "Email").attributes("type")).toBe("email");
    // Signing in is offered, not required -- and comes straight back here.
    const signIn = wrapper.find("a[href='/account?redirect=/checkout']");
    expect(signIn.text()).toBe("Sign in");
    expect(wrapper.find("[data-order-summary]").text()).toContain("Gold Bangle");
  });

  it("doesn't ask a signed-in customer for their email", async () => {
    mockFetchRoutes({ "/auth/me": SIGNED_IN, "/cart": () => jsonResponse(cart()) });

    const wrapper = await mountCheckout();

    expect(wrapper.text()).toContain("Signed in as jane@example.com");
    expect(wrapper.findAll("label").some((label) => label.text().startsWith("Email"))).toBe(false);
  });

  it("says the cart is empty, with no form, when there's nothing to check out", async () => {
    mockFetchRoutes({
      "/auth/me": SIGNED_OUT,
      "/cart": () =>
        jsonResponse(
          cart({ id: null, items: [], subtotal: "0.00", shippingFee: "0.00", total: "0.00" }),
        ),
    });

    const wrapper = await mountCheckout();

    expect(wrapper.text()).toContain("Your cart is empty.");
    expect(wrapper.find("form").exists()).toBe(false);
  });

  it("reloads the cart when the shopper signs in from the header (their guest cart joins the account's)", async () => {
    const fetchMock = mockFetchRoutes({
      "/auth/me": SIGNED_OUT,
      "/cart": () => jsonResponse(cart()),
    });
    const wrapper = await mountCheckout();
    expect(requestedUrls(fetchMock, "/cart")).toHaveLength(1);

    // What the header's sign-in form does on success (see useAuth).
    useState<PublicUser | null>("auth-user").value = USER;
    await flushPromises();

    expect(requestedUrls(fetchMock, "/cart")).toHaveLength(2);
    expect(wrapper.text()).toContain("Signed in as jane@example.com");
  });

  it("asks for a Pakistani address: mobile number, city suggestions and a province", async () => {
    mockFetchRoutes({ "/auth/me": SIGNED_OUT, "/cart": () => jsonResponse(cart()) });

    const wrapper = await mountCheckout();

    // The country code is fixed in front of the box; the shopper types the rest.
    const mobile = field(wrapper, "Mobile number");
    expect(mobile.attributes()).toMatchObject({
      type: "tel",
      autocomplete: "tel-national",
      placeholder: "300 1234567",
    });
    const countryCode = wrapper.get(`#${mobile.attributes("aria-describedby")}`);
    expect(countryCode.text()).toBe("+92");
    // Not every order gets a call: returning customers may be confirmed straight away.
    expect(wrapper.text()).toContain("We may call to confirm your order.");
    const cities = wrapper.findAll(`datalist#${field(wrapper, "City").attributes("list")} option`);
    expect(cities.map((option) => option.attributes("value"))).toEqual(
      expect.arrayContaining(["Karachi", "Lahore", "Islamabad", "Rawalpindi", "Faisalabad"]),
    );
    const provinces = field(wrapper, "Province").findAll("option");
    expect(provinces.map((option) => option.text())).toEqual([
      "Choose a province",
      "Punjab",
      "Sindh",
      "Khyber Pakhtunkhwa",
      "Balochistan",
      "Islamabad Capital Territory",
      "Gilgit-Baltistan",
      "Azad Jammu and Kashmir",
    ]);
    expect(field(wrapper, "Postal code (optional)").exists()).toBe(true);
    expect(wrapper.text()).not.toContain("Country");
  });

  it("asks for the province before the city", async () => {
    mockFetchRoutes({ "/auth/me": SIGNED_OUT, "/cart": () => jsonResponse(cart()) });

    const wrapper = await mountCheckout();

    const order = wrapper
      .findAll("label")
      .map((label) => /^(Province|City|Postal code)/.exec(label.text())?.[0])
      .filter(Boolean);
    expect(order).toEqual(["Province", "City", "Postal code"]);
  });

  it("draws province and city as matching dropdowns, with the same arrow", async () => {
    mockFetchRoutes({ "/auth/me": SIGNED_OUT, "/cart": () => jsonResponse(cart()) });

    const wrapper = await mountCheckout();

    for (const label of ["Province", "City"]) {
      const control = field(wrapper, label);
      // The browser's own arrow is hidden; the store draws one, the same on both.
      expect(control.classes()).toContain("appearance-none");
      expect(
        control.element.parentElement?.querySelector("svg[data-dropdown-arrow]"),
      ).not.toBeNull();
    }
  });

  it("shows the flat-rate delivery method with its price", async () => {
    mockFetchRoutes({
      "/auth/me": SIGNED_OUT,
      "/cart": () =>
        jsonResponse(
          cart({ shippingFee: "300.00", total: "2700.00", freeShippingThreshold: null }),
        ),
    });

    const wrapper = await mountCheckout();

    const delivery = wrapper.get("[data-delivery-method]");
    const method = delivery.get("input[type=radio][name=deliveryMethod]");
    expect((method.element as HTMLInputElement).checked).toBe(true);
    expect(method.attributes("value")).toBe("FLAT_RATE");
    expect(delivery.text()).toContain("Flat rate");
    expect(delivery.get("[data-delivery-price]").text()).toBe(rs("300.00"));
    expect(delivery.text()).toContain("Delivered in 3–5 working days.");
  });

  it("shows the delivery method as free once the order qualifies", async () => {
    mockFetchRoutes({
      "/auth/me": SIGNED_OUT,
      "/cart": () => jsonResponse(cart({ shippingFee: "0.00", total: "2400.00" })),
    });

    const wrapper = await mountCheckout();

    expect(wrapper.get("[data-delivery-price]").text()).toBe("Free");
  });

  it("says placing the order means agreeing to the terms and returns policy", async () => {
    mockFetchRoutes({ "/auth/me": SIGNED_OUT, "/cart": () => jsonResponse(cart()) });

    const wrapper = await mountCheckout();

    const agreement = wrapper.get("[data-agreement]");
    expect(agreement.text()).toBe(
      "By placing your order, you agree to our Terms & conditions and Returns & exchange policy.",
    );
    expect(agreement.findAll("a").map((link) => link.attributes("href"))).toEqual([
      "/policies/terms",
      "/policies/returns",
    ]);
  });

  it("offers cash on delivery as the payment method", async () => {
    mockFetchRoutes({ "/auth/me": SIGNED_OUT, "/cart": () => jsonResponse(cart()) });

    const wrapper = await mountCheckout();

    const method = wrapper.get("input[type=radio][name=paymentMethod]");
    expect((method.element as HTMLInputElement).checked).toBe(true);
    expect(method.attributes("value")).toBe("CASH_ON_DELIVERY");
    expect(wrapper.get("[data-payment]").text()).toContain("Cash on delivery");
    expect(wrapper.get("[data-payment]").text()).toContain("Pay in cash when your order arrives.");
  });

  it("totals the order with the delivery fee", async () => {
    mockFetchRoutes({ "/auth/me": SIGNED_OUT, "/cart": () => jsonResponse(cart()) });

    const wrapper = await mountCheckout();

    const summary = wrapper.get("[data-order-summary]");
    expect(summary.get("[data-subtotal]").text()).toBe(rs("2400.00"));
    expect(summary.get("[data-shipping-fee]").text()).toBe(rs("250.00"));
    expect(summary.get("[data-total]").text()).toBe(rs("2650.00"));
    expect(summary.text()).toContain(`Free delivery on orders of ${rs("5000.00")} or more.`);
  });

  it("shows free delivery as Free", async () => {
    mockFetchRoutes({
      "/auth/me": SIGNED_OUT,
      "/cart": () => jsonResponse(cart({ shippingFee: "0.00", total: "2400.00" })),
    });

    const wrapper = await mountCheckout();

    expect(wrapper.get("[data-shipping-fee]").text()).toBe("Free");
  });

  describe("placing an order", () => {
    it("shows each problem next to its field and sends nothing", async () => {
      const fetchMock = mockFetchRoutes({
        "/auth/me": SIGNED_OUT,
        "/cart": () => jsonResponse(cart()),
      });
      const wrapper = await mountCheckout();
      await field(wrapper, "Mobile number").setValue("12345");

      await wrapper.find("form").trigger("submit");
      await flushPromises();

      expect(field(wrapper, "Full name").attributes("aria-invalid")).toBe("true");
      expect(wrapper.text()).toContain("Enter your email so we can send you order updates");
      expect(wrapper.text()).toContain("Enter a Pakistani mobile number, e.g. 300 1234567");
      expect(wrapper.text()).toContain("Enter the city");
      expect(wrapper.text()).toContain("Choose a province");
      // Optional fields aren't flagged.
      expect(field(wrapper, "Nearest landmark").attributes("aria-invalid")).toBeUndefined();
      expect(requestedUrls(fetchMock, "/orders/checkout")).toHaveLength(0);
    });

    it("places a guest's order and opens it with its access token", async () => {
      let body: unknown;
      mockFetchRoutes({
        "/auth/me": SIGNED_OUT,
        "/cart": () => jsonResponse(cart()),
        "/orders/checkout": (_url, init) => {
          body = JSON.parse(init?.body as string);
          return jsonResponse({ data: { ...ORDER, accessToken: "tok123" } }, 201);
        },
      });
      const wrapper = await mountCheckout();

      await field(wrapper, "Email").setValue("ayesha@example.com");
      await fillAddress(wrapper);
      await wrapper.find("form").trigger("submit");
      await flushPromises();

      expect(body).toEqual({
        email: "ayesha@example.com",
        paymentMethod: "CASH_ON_DELIVERY",
        shippingAddress: {
          recipientName: "Ayesha Khan",
          phone: "+923001234567",
          line1: "House 12, Street 4, Gulberg III",
          city: "Lahore",
          state: "Punjab",
          country: "PK",
        },
      });
      // Navigation lazy-loads the order page, so wait for it to land.
      await vi.waitFor(() => expect(useRouter().currentRoute.value.path).toBe("/orders/o1"));
      expect(useRouter().currentRoute.value.query).toEqual({ placed: "1", token: "tok123" });
    });

    it("places a signed-in customer's order without asking for an email", async () => {
      let body: Record<string, unknown> = {};
      mockFetchRoutes({
        "/auth/me": SIGNED_IN,
        "/cart": () => jsonResponse(cart()),
        "/orders/checkout": (_url, init) => {
          body = JSON.parse(init?.body as string) as Record<string, unknown>;
          return jsonResponse({ data: { ...ORDER, isGuest: false } }, 201);
        },
      });
      const wrapper = await mountCheckout();

      await fillAddress(wrapper);
      await field(wrapper, "Postal code").setValue("54000");
      await wrapper.find("form").trigger("submit");
      await flushPromises();

      expect(body.email).toBeUndefined();
      expect(body.shippingAddress).toMatchObject({ postalCode: "54000" });
      await vi.waitFor(() => expect(useRouter().currentRoute.value.path).toBe("/orders/o1"));
      expect(useRouter().currentRoute.value.query).toEqual({ placed: "1" });
    });

    it("shows the API's reason when the order is refused, and stays on the page", async () => {
      const reason =
        "Cash on delivery is available on orders up to Rs 1,500. Please remove some items.";
      mockFetchRoutes({
        "/auth/me": SIGNED_IN,
        "/cart": () => jsonResponse(cart()),
        "/orders/checkout": () =>
          jsonResponse({ error: { code: "BAD_REQUEST", message: reason } }, 400),
      });
      const wrapper = await mountCheckout();

      await fillAddress(wrapper);
      await wrapper.find("form").trigger("submit");
      await flushPromises();

      expect(wrapper.find("[role=alert]").text()).toContain(reason);
      expect(useRouter().currentRoute.value.path).toBe("/checkout");
    });
  });
  describe("saving a guest's details for next time", () => {
    const SAVED_KEY = "kiranabar:checkout-details";
    const saveBox = (wrapper: VueWrapper) => field(wrapper, "Save this information for next time");

    function placingSucceeds() {
      return mockFetchRoutes({
        "/auth/me": SIGNED_OUT,
        "/cart": () => jsonResponse(cart()),
        "/orders/checkout": () => jsonResponse({ data: { ...ORDER, accessToken: "tok" } }, 201),
      });
    }

    async function placeOrder(wrapper: VueWrapper) {
      await wrapper.find("form").trigger("submit");
      await flushPromises();
      await vi.waitFor(() => expect(useRouter().currentRoute.value.path).toBe("/orders/o1"));
    }

    it("offers a guest the choice, unticked to start, saying where it's kept", async () => {
      mockFetchRoutes({ "/auth/me": SIGNED_OUT, "/cart": () => jsonResponse(cart()) });

      const wrapper = await mountCheckout();

      expect(saveBox(wrapper).attributes("type")).toBe("checkbox");
      expect((saveBox(wrapper).element as HTMLInputElement).checked).toBe(false);
      expect(wrapper.text()).toContain("Kept on this device only.");
    });

    it("isn't offered to a signed-in customer", async () => {
      mockFetchRoutes({ "/auth/me": SIGNED_IN, "/cart": () => jsonResponse(cart()) });

      const wrapper = await mountCheckout();

      expect(
        wrapper.findAll("label").some((label) => label.text().startsWith("Save this information")),
      ).toBe(false);
    });

    it("remembers the details once the order is placed, and fills them in next time", async () => {
      placingSucceeds();
      const first = await mountCheckout();
      await field(first, "Email").setValue("ayesha@example.com");
      await fillAddress(first);
      await field(first, "Nearest landmark").setValue("Near Liberty Market");
      await saveBox(first).setValue(true);
      await placeOrder(first);

      clearNuxtData();
      placingSucceeds();
      const next = await mountCheckout();

      expect((field(next, "Email").element as HTMLInputElement).value).toBe("ayesha@example.com");
      expect((field(next, "Full name").element as HTMLInputElement).value).toBe("Ayesha Khan");
      expect((field(next, "Mobile number").element as HTMLInputElement).value).toBe("300 1234567");
      expect((field(next, "Address").element as HTMLInputElement).value).toBe(
        "House 12, Street 4, Gulberg III",
      );
      expect((field(next, "Nearest landmark").element as HTMLInputElement).value).toBe(
        "Near Liberty Market",
      );
      expect((field(next, "City").element as HTMLInputElement).value).toBe("Lahore");
      expect((field(next, "Province").element as HTMLSelectElement).value).toBe("Punjab");
      expect((saveBox(next).element as HTMLInputElement).checked).toBe(true);
    });

    it("doesn't save anything when the box is left unticked", async () => {
      placingSucceeds();
      const wrapper = await mountCheckout();
      await field(wrapper, "Email").setValue("ayesha@example.com");
      await fillAddress(wrapper);

      await placeOrder(wrapper);

      expect(localStorage.getItem(SAVED_KEY)).toBeNull();
    });

    it("forgets saved details when the box is unticked for an order", async () => {
      localStorage.setItem(
        SAVED_KEY,
        JSON.stringify({ email: "old@example.com", recipientName: "Old Name" }),
      );
      placingSucceeds();
      const wrapper = await mountCheckout();
      expect((field(wrapper, "Full name").element as HTMLInputElement).value).toBe("Old Name");
      await field(wrapper, "Email").setValue("ayesha@example.com");
      await fillAddress(wrapper);

      await saveBox(wrapper).setValue(false);
      await placeOrder(wrapper);

      expect(localStorage.getItem(SAVED_KEY)).toBeNull();
    });

    it("doesn't save when the order is refused", async () => {
      mockFetchRoutes({
        "/auth/me": SIGNED_OUT,
        "/cart": () => jsonResponse(cart()),
        "/orders/checkout": () =>
          jsonResponse({ error: { code: "BAD_REQUEST", message: "Cart is empty" } }, 400),
      });
      const wrapper = await mountCheckout();
      await field(wrapper, "Email").setValue("ayesha@example.com");
      await fillAddress(wrapper);
      await saveBox(wrapper).setValue(true);

      await wrapper.find("form").trigger("submit");
      await flushPromises();

      expect(wrapper.find("[role=alert]").exists()).toBe(true);
      expect(localStorage.getItem(SAVED_KEY)).toBeNull();
    });

    it("ignores saved details it can't read, leaving the form empty", async () => {
      localStorage.setItem(SAVED_KEY, "{not json");
      mockFetchRoutes({ "/auth/me": SIGNED_OUT, "/cart": () => jsonResponse(cart()) });

      const wrapper = await mountCheckout();

      expect((field(wrapper, "Full name").element as HTMLInputElement).value).toBe("");
      expect((saveBox(wrapper).element as HTMLInputElement).checked).toBe(false);
    });

    it("still checks out when the browser blocks storage", async () => {
      vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
        throw new Error("SecurityError");
      });
      vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
        throw new Error("SecurityError");
      });
      placingSucceeds();
      const wrapper = await mountCheckout();
      await field(wrapper, "Email").setValue("ayesha@example.com");
      await fillAddress(wrapper);
      await saveBox(wrapper).setValue(true);

      await placeOrder(wrapper);
      vi.restoreAllMocks();
    });
  });
  describe("billing address", () => {
    const sameAsDelivery = (wrapper: VueWrapper) =>
      field(wrapper, "Billing address is the same as delivery");

    async function differentBilling(wrapper: VueWrapper) {
      await sameAsDelivery(wrapper).setValue(false);
      await billingField(wrapper, "Full name").setValue("Khan Traders");
      await billingField(wrapper, "Address").setValue("Office 5, Blue Area");
      await billingField(wrapper, "Province").setValue("Islamabad Capital Territory");
      await billingField(wrapper, "City").setValue("Islamabad");
      await billingField(wrapper, "Postal code").setValue("44000");
    }

    it("sends the bill to the delivery address unless the shopper says otherwise", async () => {
      mockFetchRoutes({ "/auth/me": SIGNED_IN, "/cart": () => jsonResponse(cart()) });

      const wrapper = await mountCheckout();

      expect((sameAsDelivery(wrapper).element as HTMLInputElement).checked).toBe(true);
      expect(wrapper.find("[data-billing-address]").exists()).toBe(false);
    });

    it("asks for a billing address when it's different, with an optional mobile number", async () => {
      mockFetchRoutes({ "/auth/me": SIGNED_IN, "/cart": () => jsonResponse(cart()) });
      const wrapper = await mountCheckout();

      await sameAsDelivery(wrapper).setValue(false);

      const labels = wrapper
        .get("[data-billing-address]")
        .findAll("label")
        .map(
          (label) =>
            /^(Full name|Mobile number|Address|Nearest landmark|Province|City|Postal code)/.exec(
              label.text(),
            )?.[0],
        );
      expect(labels).toEqual([
        "Full name",
        "Mobile number",
        "Address",
        "Nearest landmark",
        "Province",
        "City",
        "Postal code",
      ]);
      const mobile = billingField(wrapper, "Mobile number");
      expect(mobile.element.closest("label")?.textContent).toContain("Mobile number (optional)");
      expect(wrapper.get(`#${mobile.attributes("aria-describedby")}`).text()).toBe("+92");
    });

    it("sends a billing mobile number when one is given", async () => {
      let body: Record<string, unknown> = {};
      mockFetchRoutes({
        "/auth/me": SIGNED_IN,
        "/cart": () => jsonResponse(cart()),
        "/orders/checkout": (_url, init) => {
          body = JSON.parse(init?.body as string) as Record<string, unknown>;
          return jsonResponse({ data: ORDER }, 201);
        },
      });
      const wrapper = await mountCheckout();
      await fillAddress(wrapper);
      await differentBilling(wrapper);
      await billingField(wrapper, "Mobile number").setValue("321 7654321");

      await wrapper.find("form").trigger("submit");
      await flushPromises();

      expect(body.billingAddress).toMatchObject({ phone: "+923217654321" });
    });

    it("sends the billing address with the order", async () => {
      let body: Record<string, unknown> = {};
      mockFetchRoutes({
        "/auth/me": SIGNED_IN,
        "/cart": () => jsonResponse(cart()),
        "/orders/checkout": (_url, init) => {
          body = JSON.parse(init?.body as string) as Record<string, unknown>;
          return jsonResponse({ data: ORDER }, 201);
        },
      });
      const wrapper = await mountCheckout();
      await fillAddress(wrapper);
      await differentBilling(wrapper);

      await wrapper.find("form").trigger("submit");
      await flushPromises();

      expect(body.billingAddress).toEqual({
        recipientName: "Khan Traders",
        line1: "Office 5, Blue Area",
        city: "Islamabad",
        state: "Islamabad Capital Territory",
        postalCode: "44000",
        country: "PK",
      });
      await vi.waitFor(() => expect(useRouter().currentRoute.value.path).toBe("/orders/o1"));
    });

    it("shows billing problems in the billing form, and sends nothing", async () => {
      const fetchMock = mockFetchRoutes({
        "/auth/me": SIGNED_IN,
        "/cart": () => jsonResponse(cart()),
      });
      const wrapper = await mountCheckout();
      await fillAddress(wrapper);
      await sameAsDelivery(wrapper).setValue(false);

      await wrapper.find("form").trigger("submit");
      await flushPromises();

      const billing = wrapper.get("[data-billing-address]");
      expect(billingField(wrapper, "City").attributes("aria-invalid")).toBe("true");
      expect(billing.text()).toContain("Enter the city");
      expect(billing.text()).toContain("Choose a province");
      // The delivery address was filled in, so it isn't flagged.
      expect(field(wrapper, "City").attributes("aria-invalid")).toBeUndefined();
      expect(requestedUrls(fetchMock, "/orders/checkout")).toHaveLength(0);
    });

    it("is saved for next time along with the rest, for a guest who asks", async () => {
      mockFetchRoutes({
        "/auth/me": SIGNED_OUT,
        "/cart": () => jsonResponse(cart()),
        "/orders/checkout": () => jsonResponse({ data: { ...ORDER, accessToken: "tok" } }, 201),
      });
      const first = await mountCheckout();
      await field(first, "Email").setValue("ayesha@example.com");
      await fillAddress(first);
      await differentBilling(first);
      await field(first, "Save this information for next time").setValue(true);
      await first.find("form").trigger("submit");
      await flushPromises();
      await vi.waitFor(() => expect(useRouter().currentRoute.value.path).toBe("/orders/o1"));

      clearNuxtData();
      const next = await mountCheckout();

      expect((sameAsDelivery(next).element as HTMLInputElement).checked).toBe(false);
      expect((billingField(next, "Full name").element as HTMLInputElement).value).toBe(
        "Khan Traders",
      );
      expect((billingField(next, "Province").element as HTMLSelectElement).value).toBe(
        "Islamabad Capital Territory",
      );
    });
  });
});
