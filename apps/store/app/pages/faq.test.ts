import { mountSuspended } from "@nuxt/test-utils/runtime";
import { describe, expect, it } from "vitest";
import FaqPage from "./faq.vue";
import { mockFetchRoutes } from "../test/mock-fetch";
import { flushPromises } from "@vue/test-utils";
import { clearNuxtData } from "#imports";
import { STORE_CONTACT_ROUTE, expectSavedContact } from "../test/store-contact";

const mountFaq = () => mountSuspended(FaqPage, { route: "/faq" });

/** The questions shown, by topic. */
function questionsByTopic(wrapper: Awaited<ReturnType<typeof mountFaq>>) {
  return wrapper
    .findAll("[data-faq-topic]")
    .map((topic) => [
      topic.find("h2").text(),
      topic.findAll("details summary").map((question) => question.text()),
    ]);
}

describe("FAQ page", () => {
  it("answers the common questions, grouped by topic, each opening on its own", async () => {
    const wrapper = await mountFaq();

    expect(wrapper.find("h1").text()).toBe("Frequently asked questions");
    expect(questionsByTopic(wrapper)).toEqual([
      [
        "Ordering & payment",
        [
          "How do I pay?",
          "Do I need an account to order?",
          "Why did you call me after I ordered?",
          "Can I save products for later?",
        ],
      ],
      [
        "Delivery",
        ["How much is delivery, and how long does it take?", "Do you deliver to my city?"],
      ],
      [
        "Your order",
        [
          "How do I track my order?",
          "Will I get updates about my order?",
          "Can I cancel my order?",
        ],
      ],
      ["Returns & refunds", ["Can I return or exchange an item?", "How do I get a refund?"]],
      ["Reviews & help", ["Who can write reviews?", "How can I contact you?"]],
    ]);
  });

  it("links each topic from the top of the page", async () => {
    const wrapper = await mountFaq();

    const links = wrapper.findAll("[data-faq-topics] a");
    expect(links.map((link) => link.text())).toEqual([
      "Ordering & payment",
      "Delivery",
      "Your order",
      "Returns & refunds",
      "Reviews & help",
    ]);
    for (const link of links) {
      const id = link.attributes("href")!.replace(/^#/, "");
      expect(wrapper.find(`[data-faq-topic][id='${id}']`).exists()).toBe(true);
    }
  });

  it("points to the full policies and the contact page", async () => {
    const wrapper = await mountFaq();

    const hrefs = wrapper.findAll("details a").map((link) => link.attributes("href"));
    expect(hrefs).toEqual(
      expect.arrayContaining([
        "/policies/shipping",
        "/policies/returns",
        "/contact",
        "/orders",
        "/track-order",
        "/wishlist",
      ]),
    );
    expect(wrapper.text()).toContain("within 7 days of receiving it");
  });

  it("narrows the questions as the shopper searches, opening the ones that match", async () => {
    const wrapper = await mountFaq();

    await wrapper.get("input[type=search]").setValue("refund");

    expect(questionsByTopic(wrapper)).toEqual([
      ["Returns & refunds", ["Can I return or exchange an item?", "How do I get a refund?"]],
    ]);
    for (const question of wrapper.findAll("details")) {
      expect((question.element as HTMLDetailsElement).open).toBe(true);
    }
  });

  it("says when nothing matches, and offers WhatsApp instead", async () => {
    const wrapper = await mountFaq();

    await wrapper.get("input[type=search]").setValue("helicopter");

    expect(wrapper.findAll("details")).toHaveLength(0);
    const empty = wrapper.get("[data-faq-empty]");
    expect(empty.text()).toContain("No questions match “helicopter”.");
    expect(empty.find("a").attributes("href")).toBe("https://wa.me/923344695252");
  });

  it("ends with a way to ask anything else", async () => {
    const wrapper = await mountFaq();

    const ask = wrapper.get("[data-faq-ask]");
    expect(ask.find("h2").text()).toBe("Still have a question?");
    expect(ask.text()).toContain("Monday to Saturday, 7:00 AM – 5:00 PM");
    expect(ask.findAll("a").map((link) => [link.text(), link.attributes("href")])).toEqual([
      ["Message us on WhatsApp", "https://wa.me/923344695252"],
      ["Contact us", "/contact"],
    ]);
  });

  it("explains the confirmation call, and that returning customers may skip it", async () => {
    const wrapper = await mountFaq();

    const question = wrapper
      .findAll("details")
      .find((item) => item.find("summary").text() === "Why did you call me after I ordered?")!;
    expect(question.text()).toContain(
      "Returning customers with a good record are often confirmed straight away, without a call.",
    );
  });

  it("shows the contact details saved in the admin", async () => {
    clearNuxtData("store-contact");
    mockFetchRoutes({ ...STORE_CONTACT_ROUTE });

    const wrapper = await mountSuspended(FaqPage, { route: "/faq" });
    await flushPromises();

    expectSavedContact(wrapper, ["whatsapp", "hours"]);
    expect(wrapper.text()).toContain("+92 300 1112222");
    clearNuxtData("store-contact");
  });
});
