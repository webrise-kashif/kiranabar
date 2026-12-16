import { mountSuspended } from "@nuxt/test-utils/runtime";
import { describe, expect, it } from "vitest";
import PrivacyPage from "./privacy.vue";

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
});
