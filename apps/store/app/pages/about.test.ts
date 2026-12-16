import { mountSuspended } from "@nuxt/test-utils/runtime";
import { describe, expect, it } from "vitest";
import AboutPage from "./about.vue";

describe("About page", () => {
  it("introduces the store and leads to the shop and contact page", async () => {
    const wrapper = await mountSuspended(AboutPage, { route: "/about" });

    expect(wrapper.find("h1").text()).toBe("About Kiranabar");
    expect(wrapper.text()).toContain("Islamabad");
    expect(wrapper.find("main a[href='/products']").exists()).toBe(true);
    expect(wrapper.find("main a[href='/contact']").exists()).toBe(true);
  });
});
