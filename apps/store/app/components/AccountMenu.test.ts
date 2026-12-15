import type { PublicUser } from "@kiranabar/types";
import { mountSuspended } from "@nuxt/test-utils/runtime";
import { flushPromises } from "@vue/test-utils";
import { afterEach, describe, expect, it } from "vitest";
import { useRouter, useState } from "#imports";
import AccountMenu from "./AccountMenu.vue";

const USER: PublicUser = {
  id: "u1",
  email: "jane@example.com",
  role: "CUSTOMER",
  createdAt: "2026-01-01T00:00:00.000Z",
};

const mounted: { unmount(): void }[] = [];

async function mountMenu(user: PublicUser | null) {
  useState("auth-user").value = user;
  const wrapper = await mountSuspended(AccountMenu, { attachTo: document.body });
  mounted.push(wrapper);
  return wrapper;
}

describe("AccountMenu", () => {
  afterEach(() => {
    mounted.splice(0).forEach((wrapper) => wrapper.unmount());
    useState("auth-user").value = null;
  });

  it("is a plain Sign in link, as a person icon, when nobody is signed in", async () => {
    const wrapper = await mountMenu(null);

    const link = wrapper.find("a[href='/account']");
    expect(link.attributes("aria-label")).toBe("Sign in");
    expect(link.find("svg[aria-hidden='true']").exists()).toBe(true);
    expect(wrapper.find("button").exists()).toBe(false);
  });

  it("opens a menu with the account and My orders when signed in", async () => {
    const wrapper = await mountMenu(USER);
    const button = wrapper.get("button[aria-label='Account']");
    expect(button.attributes("aria-expanded")).toBe("false");
    expect(wrapper.find("a[href='/orders']").exists()).toBe(false);

    await button.trigger("click");

    expect(button.attributes("aria-expanded")).toBe("true");
    expect(wrapper.findAll("a").map((link) => [link.text(), link.attributes("href")])).toEqual([
      ["My account", "/account"],
      ["My orders", "/orders"],
    ]);
    expect(wrapper.text()).toContain("jane@example.com");
  });

  it("closes on Escape, handing focus back to the button", async () => {
    const wrapper = await mountMenu(USER);
    const button = wrapper.get("button[aria-label='Account']");
    await button.trigger("click");

    await wrapper.get("a[href='/orders']").trigger("keydown", { key: "Escape" });

    expect(button.attributes("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(button.element);
  });

  it("closes on a click outside it", async () => {
    const wrapper = await mountMenu(USER);
    const button = wrapper.get("button[aria-label='Account']");
    await button.trigger("click");

    document.body.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    await flushPromises();

    expect(button.attributes("aria-expanded")).toBe("false");
  });

  it("closes once a link in it has been followed", async () => {
    const wrapper = await mountMenu(USER);
    const button = wrapper.get("button[aria-label='Account']");
    await button.trigger("click");

    await useRouter().push("/orders");
    await flushPromises();

    expect(button.attributes("aria-expanded")).toBe("false");
  });
});
