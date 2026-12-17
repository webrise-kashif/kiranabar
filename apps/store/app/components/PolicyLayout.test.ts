import { mountSuspended } from "@nuxt/test-utils/runtime";
import { describe, expect, it } from "vitest";
import PolicyLayout from "./PolicyLayout.vue";

const mountLayout = () =>
  mountSuspended(PolicyLayout, {
    props: {
      title: "Privacy policy",
      summary: "What we collect, and why.",
      updated: "16 December 2026",
      sections: [
        { id: "collect", title: "What we collect" },
        { id: "use", title: "How we use it" },
      ],
    },
    slots: {
      default: () => "The policy text.",
    },
  });

describe("PolicyLayout", () => {
  it("opens with a band: the title, a summary, and when it was last updated", async () => {
    const wrapper = await mountLayout();

    const header = wrapper.get("[data-policy-hero]");
    expect(header.find("h1").text()).toBe("Privacy policy");
    expect(header.text()).toContain("What we collect, and why.");
    expect(header.text()).toContain("Last updated 16 December 2026");
  });

  it("lists the sections at the top, each jumping to its heading", async () => {
    const wrapper = await mountLayout();

    const contents = wrapper.get("nav[aria-label='On this page']");
    expect(contents.findAll("a").map((link) => [link.text(), link.attributes("href")])).toEqual([
      ["What we collect", "#collect"],
      ["How we use it", "#use"],
    ]);
  });

  it("puts the page's text in a reading card", async () => {
    const wrapper = await mountLayout();

    expect(wrapper.get("article").text()).toBe("The policy text.");
  });
});
