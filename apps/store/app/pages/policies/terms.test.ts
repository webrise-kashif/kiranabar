import { mountSuspended } from "@nuxt/test-utils/runtime";
import { describe, expect, it } from "vitest";
import TermsPage from "./terms.vue";

describe("Terms & conditions page", () => {
  it("covers ordering, prices, payment, cancelling and returns", async () => {
    const wrapper = await mountSuspended(TermsPage, { route: "/policies/terms" });

    expect(wrapper.find("h1").text()).toBe("Terms & conditions");
    expect(wrapper.findAll("h2").map((heading) => heading.text())).toEqual([
      "Orders",
      "Prices and delivery charges",
      "Payment",
      "Cancelling an order",
      "Returns and exchanges",
      "Reviews",
      "Your account",
      "Contact us",
    ]);
    expect(wrapper.find("a[href='/policies/returns']").exists()).toBe(true);
    expect(wrapper.find("a[href='/policies/shipping']").exists()).toBe(true);
  });
});
