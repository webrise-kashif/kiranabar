import { mountSuspended } from "@nuxt/test-utils/runtime";
import { describe, expect, it } from "vitest";
import FaqPage from "./faq.vue";

describe("FAQ page", () => {
  it("answers the common questions, each opening on its own", async () => {
    const wrapper = await mountSuspended(FaqPage, { route: "/faq" });

    expect(wrapper.find("h1").text()).toBe("Frequently asked questions");
    expect(wrapper.findAll("details summary").map((question) => question.text())).toEqual([
      "How do I pay?",
      "How much is delivery, and how long does it take?",
      "Do I need an account to order?",
      "Why did you call me after I ordered?",
      "How do I track my order?",
      "Can I cancel my order?",
      "Can I return or exchange an item?",
      "How do I get a refund?",
      "How can I contact you?",
    ]);
  });

  it("points to the full policies and the contact page", async () => {
    const wrapper = await mountSuspended(FaqPage, { route: "/faq" });

    const hrefs = wrapper.findAll("details a").map((link) => link.attributes("href"));
    expect(hrefs).toEqual(
      expect.arrayContaining([
        "/policies/shipping",
        "/policies/returns",
        "/contact",
        "/orders",
        "/track-order",
      ]),
    );
    expect(wrapper.text()).toContain("within 7 days of receiving it");
  });
});
