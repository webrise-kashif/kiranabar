import { mountSuspended } from "@nuxt/test-utils/runtime";
import { flushPromises } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import { defineComponent, h } from "vue";
import { clearNuxtData } from "#imports";
import { jsonResponse, mockFetchRoutes } from "../test/mock-fetch";
import { useStoreContact } from "./useStoreContact";

/** Renders what the composable gives, to read it back. */
const Probe = defineComponent({
  setup() {
    const { contact, whatsappUrl } = useStoreContact();
    return () => h("pre", JSON.stringify({ ...contact.value, link: whatsappUrl("Hi there") }));
  },
});

async function read() {
  const wrapper = await mountSuspended(Probe);
  await flushPromises();
  return JSON.parse(wrapper.text()) as Record<string, string>;
}

describe("useStoreContact", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    clearNuxtData("store-contact");
  });

  it("gives the details saved in the admin, ready to show and link", async () => {
    mockFetchRoutes({
      "/settings/contact": () =>
        jsonResponse({
          data: {
            phone: "+923001112222",
            whatsapp: "+923009998888",
            email: "hello@kiranabar.pk",
            location: "Lahore, Pakistan",
            hours: "Every day, 9:00 AM – 9:00 PM",
          },
        }),
    });

    expect(await read()).toEqual({
      phone: "+923001112222",
      phoneDisplay: "+92 300 1112222",
      whatsapp: "923009998888",
      email: "hello@kiranabar.pk",
      location: "Lahore, Pakistan",
      hours: "Every day, 9:00 AM – 9:00 PM",
      link: "https://wa.me/923009998888?text=Hi%20there",
    });
  });

  it("falls back to the store's original details when they can't be loaded", async () => {
    mockFetchRoutes({
      "/settings/contact": () =>
        jsonResponse({ error: { code: "INTERNAL", message: "boom" } }, 500),
    });

    expect(await read()).toMatchObject({
      phoneDisplay: "+92 334 4695252",
      whatsapp: "923344695252",
      email: "kiranabarofficial@gmail.com",
    });
  });
});
