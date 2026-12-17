import { mountSuspended } from "@nuxt/test-utils/runtime";
import { describe, expect, it } from "vitest";
import RichText from "./RichText.vue";

describe("RichText", () => {
  it("shows paragraphs, bold and italic text", async () => {
    const wrapper = await mountSuspended(RichText, {
      props: { text: "Our **Steel Set**, an *essential*.\nMade to last.\n\nRust free." },
    });

    const paragraphs = wrapper.findAll("p");
    expect(paragraphs).toHaveLength(2);
    expect(paragraphs[0]!.find("strong").text()).toBe("Steel Set");
    expect(paragraphs[0]!.find("em").text()).toBe("essential");
    expect(paragraphs[0]!.find("br").exists()).toBe(true);
    expect(paragraphs[1]!.text()).toBe("Rust free.");
  });

  it("shows bulleted and numbered lists, and headings", async () => {
    const wrapper = await mountSuspended(RichText, {
      props: { text: "## In the box\n- Shower head\n- Hose\n\n1. Unbox\n2. Fit" },
    });

    expect(wrapper.find("h3").text()).toBe("In the box");
    expect(wrapper.findAll("ul li").map((li) => li.text())).toEqual(["Shower head", "Hose"]);
    expect(wrapper.findAll("ol li").map((li) => li.text())).toEqual(["Unbox", "Fit"]);
  });

  it("shows HTML typed into the text as plain text, never as markup", async () => {
    const wrapper = await mountSuspended(RichText, {
      props: { text: '<img src=x onerror="alert(1)"> **<b>hi</b>**' },
    });

    expect(wrapper.find("img").exists()).toBe(false);
    expect(wrapper.find("b").exists()).toBe(false);
    expect(wrapper.text()).toContain('<img src=x onerror="alert(1)">');
    expect(wrapper.find("strong").text()).toBe("<b>hi</b>");
  });
});
