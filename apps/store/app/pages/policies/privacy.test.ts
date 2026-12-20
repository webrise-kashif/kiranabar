import { mountSuspended } from "@nuxt/test-utils/runtime";
import { describe, expect, it } from "vitest";
import PrivacyPage from "./privacy.vue";
import { mockFetchRoutes } from "../../test/mock-fetch";
import { flushPromises } from "@vue/test-utils";
import { clearNuxtData } from "#imports";
import { STORE_CONTACT_ROUTE, expectSavedContact } from "../../test/store-contact";

describe("Privacy policy page", () => {
  it("covers what's collected, why, who sees it and the shopper's choices", async () => {
    const wrapper = await mountSuspended(PrivacyPage, { route: "/policies/privacy" });

    expect(wrapper.find("h1").text()).toBe("Privacy policy");
    expect(wrapper.findAll("h2").map((heading) => heading.text())).toEqual([
      "What we collect",
      "How we use it",
      "Who we share it with",
      "Cookies and your browser",
      "Your choices",
      "Contact us",
    ]);
    expect(wrapper.text()).toContain("We never sell your information.");
    expect(wrapper.find("a[href='mailto:kiranabarofficial@gmail.com']").exists()).toBe(true);
  });

  it("lists its sections at the top, each jumping to that section's heading", async () => {
    const wrapper = await mountSuspended(PrivacyPage, { route: "/policies/privacy" });

    const links = wrapper.findAll("nav[aria-label='On this page'] a");
    expect(links.map((link) => link.text())).toEqual(
      wrapper.findAll("article h2").map((heading) => heading.text()),
    );
    for (const link of links) {
      const heading = wrapper.get(`article h2${link.attributes("href")}`);
      expect(heading.text()).toBe(link.text());
    }
  });

  it("shows the contact details saved in the admin", async () => {
    clearNuxtData("store-contact");
    mockFetchRoutes({ ...STORE_CONTACT_ROUTE });

    const wrapper = await mountSuspended(PrivacyPage, { route: "/policies/privacy" });
    await flushPromises();

    expectSavedContact(wrapper, ["email"]);
    clearNuxtData("store-contact");
  });
});
