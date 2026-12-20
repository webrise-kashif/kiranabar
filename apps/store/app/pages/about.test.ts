import type { Collection } from "@kiranabar/types";
import { mountSuspended } from "@nuxt/test-utils/runtime";
import { flushPromises } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import { jsonResponse, mockFetchRoutes } from "../test/mock-fetch";
import AboutPage from "./about.vue";
import { STORE_CONTACT_ROUTE, expectSavedContact } from "../test/store-contact";

function collection(overrides: Partial<Collection> = {}): Collection {
  return {
    id: "c1",
    name: "Kitchen",
    slug: "kitchen",
    description: null,
    status: "ACTIVE",
    parentId: null,
    imageUrl: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

async function mountAbout(collections: Collection[] = []) {
  mockFetchRoutes({
    "/collections": () =>
      jsonResponse({
        data: { items: collections, total: collections.length, page: 1, pageSize: 100 },
      }),
  });
  const wrapper = await mountSuspended(AboutPage, { route: "/about" });
  await flushPromises();
  return wrapper;
}

describe("About page", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    clearNuxtData();
  });

  it("introduces the store and leads to the shop and contact page", async () => {
    const wrapper = await mountAbout();

    expect(wrapper.find("h1").text()).toBe("About Kiranabar");
    expect(wrapper.text()).toContain("Islamabad");
    expect(wrapper.find("main a[href='/products']").exists()).toBe(true);
    expect(wrapper.find("main a[href='/contact']").exists()).toBe(true);
  });

  it("opens with the tagline and where the store is", async () => {
    const wrapper = await mountAbout();

    const header = wrapper.get("[data-about-hero]");
    expect(header.find("h1").text()).toBe("About Kiranabar");
    expect(header.text()).toContain("Everything you need, all in one place.");
    expect(header.text()).toContain("Based in Islamabad, delivering across Pakistan");
  });

  it("says who the store is, with the key facts beside it", async () => {
    const wrapper = await mountAbout();

    const story = wrapper.get("[data-about-story]");
    expect(story.find("h2").text()).toBe("Who we are");
    expect(story.text()).toContain("Kiranabar is an online store based in Islamabad");
    expect(story.text()).toContain("with or without an account");
    expect(
      story
        .findAll("[data-about-fact]")
        .map((fact) => [fact.find("dt").text(), fact.find("dd").text()]),
    ).toEqual([
      ["Based in", "Islamabad, Pakistan"],
      ["We deliver to", "Every city in Pakistan"],
      ["Delivery time", "3–5 working days"],
      ["Payment", "Cash on delivery"],
    ]);
  });

  it("shows the store's main collections, each leading to its page", async () => {
    const wrapper = await mountAbout([
      collection({ id: "a", name: "Kitchen", slug: "kitchen" }),
      collection({ id: "b", name: "Bath", slug: "bath" }),
      collection({ id: "c", name: "Taps", slug: "taps", parentId: "b" }),
    ]);

    const section = wrapper.get("[data-about-collections]");
    expect(section.find("h2").text()).toBe("What you'll find here");
    expect(
      section.findAll("[data-collection-tile]").map((tile) => tile.attributes("href")),
    ).toEqual(["/collections/kitchen", "/collections/bath"]);
    expect(section.find("a[href='/collections']").text()).toBe("All collections");
  });

  it("leaves the collections out while there are none", async () => {
    const wrapper = await mountAbout([]);

    expect(wrapper.find("[data-about-collections]").exists()).toBe(false);
  });

  it("lists what shopping here comes with, each with an icon and its details", async () => {
    const wrapper = await mountAbout();

    const cards = wrapper.findAll("[data-about-promises] [data-about-promise]");
    expect(cards.map((card) => card.find("h3").text())).toEqual([
      "Cash on delivery",
      "Delivery across Pakistan",
      "7-day returns",
      "Real people to talk to",
    ]);
    for (const card of cards) {
      expect(card.find("svg[aria-hidden='true']").exists()).toBe(true);
    }
    expect(cards[3]!.text()).toContain("Monday to Saturday, 7:00 AM – 5:00 PM");
    expect(
      cards.map((card) => {
        const link = card.find("a");
        return link.exists() ? [link.text(), link.attributes("href")] : null;
      }),
    ).toEqual([
      ["Payment questions", "/faq"],
      ["Shipping & delivery", "/policies/shipping"],
      ["Returns & exchanges", "/policies/returns"],
      ["Contact us", "/contact"],
    ]);
  });

  it("ends with every way to get in touch", async () => {
    const wrapper = await mountAbout();

    const contact = wrapper.get("[data-about-contact]");
    expect(contact.find("h2").text()).toBe("Get in touch");
    expect(contact.text()).toContain("Monday to Saturday, 7:00 AM – 5:00 PM");
    expect(contact.findAll("a").map((link) => [link.text(), link.attributes("href")])).toEqual([
      ["Message us on WhatsApp", "https://wa.me/923344695252"],
      ["+92 334 4695252", "tel:+923344695252"],
      ["kiranabarofficial@gmail.com", "mailto:kiranabarofficial@gmail.com"],
      ["Start shopping", "/products"],
    ]);
  });

  it("shows the contact details saved in the admin", async () => {
    clearNuxtData("store-contact");
    mockFetchRoutes({ ...STORE_CONTACT_ROUTE });

    const wrapper = await mountSuspended(AboutPage, { route: "/about" });
    await flushPromises();

    expectSavedContact(wrapper, ["whatsapp", "phone", "email", "hours", "location"]);
    clearNuxtData("store-contact");
  });
});
