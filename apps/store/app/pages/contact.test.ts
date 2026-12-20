import { mountSuspended } from "@nuxt/test-utils/runtime";
import { afterEach, describe, expect, it, vi } from "vitest";
import ContactPage from "./contact.vue";
import { mockFetchRoutes } from "../test/mock-fetch";
import { flushPromises } from "@vue/test-utils";
import { clearNuxtData } from "#imports";
import { STORE_CONTACT_ROUTE, expectSavedContact } from "../test/store-contact";

const mountContact = () => mountSuspended(ContactPage, { route: "/contact" });

describe("Contact page", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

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

  it("opens with a band saying WhatsApp is the quickest way", async () => {
    const wrapper = await mountContact();

    const header = wrapper.get("[data-contact-hero]");
    expect(header.find("h1").text()).toBe("Contact us");
    expect(header.text()).toContain("WhatsApp is the quickest");
  });

  it("lists each way to reach the store, with an icon", async () => {
    const wrapper = await mountContact();

    const methods = wrapper.findAll("[data-contact-method]");
    expect(methods.map((method) => method.find("h2").text())).toEqual([
      "WhatsApp",
      "Phone",
      "Email",
      "Hours",
      "Location",
    ]);
    for (const method of methods) {
      expect(method.find("svg[aria-hidden='true']").exists()).toBe(true);
    }
  });

  it("lets the shopper write a message and send it on WhatsApp, already typed", async () => {
    const open = vi.fn();
    vi.stubGlobal("open", open);
    const wrapper = await mountContact();

    const form = wrapper.get("form[data-whatsapp-form]");
    // Without JavaScript the form still goes straight to WhatsApp.
    expect(form.attributes()).toMatchObject({
      action: "https://wa.me/923344695252",
      method: "get",
      target: "_blank",
    });
    expect(wrapper.get("label[for='contact-message']").text()).toBe("Your message");
    await wrapper.get("textarea#contact-message").setValue("Order #1A2B: is it shipped?");
    await form.trigger("submit");

    expect(open).toHaveBeenCalledWith(
      "https://wa.me/923344695252?text=Order%20%231A2B%3A%20is%20it%20shipped%3F",
      "_blank",
      "noopener",
    );
  });

  it("opens a blank WhatsApp chat when no message is written", async () => {
    const open = vi.fn();
    vi.stubGlobal("open", open);
    const wrapper = await mountContact();

    await wrapper.get("form[data-whatsapp-form]").trigger("submit");

    expect(open).toHaveBeenCalledWith("https://wa.me/923344695252", "_blank", "noopener");
  });

  it("points to quick answers before the shopper has to ask", async () => {
    const wrapper = await mountContact();

    const links = wrapper.findAll("[data-quick-answers] a");
    expect(links.map((link) => [link.find("h3").text(), link.attributes("href")])).toEqual([
      ["Track your order", "/track-order"],
      ["Delivery", "/faq#delivery"],
      ["Returns & refunds", "/faq#returns"],
      ["All questions", "/faq"],
    ]);
  });

  it("shows the contact details saved in the admin", async () => {
    clearNuxtData("store-contact");
    mockFetchRoutes({ ...STORE_CONTACT_ROUTE });

    const wrapper = await mountSuspended(ContactPage, { route: "/contact" });
    await flushPromises();

    expectSavedContact(wrapper, ["whatsapp", "phone", "email", "hours", "location"]);
    clearNuxtData("store-contact");
  });
});
