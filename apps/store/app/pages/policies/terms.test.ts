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

  it("lists its sections at the top, each jumping to that section's heading", async () => {
    const wrapper = await mountSuspended(TermsPage, { route: "/policies/terms" });

    const links = wrapper.findAll("nav[aria-label='On this page'] a");
    expect(links.map((link) => link.text())).toEqual(
      wrapper.findAll("article h2").map((heading) => heading.text()),
    );
    for (const link of links) {
      const heading = wrapper.get(`article h2${link.attributes("href")}`);
      expect(heading.text()).toBe(link.text());
    }
  });
});
