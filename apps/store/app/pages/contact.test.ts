import { mountSuspended } from "@nuxt/test-utils/runtime";
import { describe, expect, it } from "vitest";
import ContactPage from "./contact.vue";

describe("Contact page", () => {
  it("gives every way to reach the store, where it is, and when", async () => {
    const wrapper = await mountSuspended(ContactPage, { route: "/contact" });

    expect(wrapper.find("h1").text()).toBe("Contact us");
    const links = wrapper.findAll("main a").map((link) => [link.text(), link.attributes("href")]);
    expect(links).toEqual(
      expect.arrayContaining([
        ["Message us on WhatsApp", "https://wa.me/923344695252"],
        ["+92 334 4695252", "tel:+923344695252"],
        ["kiranabarofficial@gmail.com", "mailto:kiranabarofficial@gmail.com"],
      ]),
    );
    expect(wrapper.text()).toContain("Islamabad, Pakistan");
    expect(wrapper.text()).toContain("Monday to Saturday, 7:00 AM – 5:00 PM");
  });
});
