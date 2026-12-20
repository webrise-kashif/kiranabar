import { mountSuspended } from "@nuxt/test-utils/runtime";
import { describe, expect, it } from "vitest";
import ReturnsPage from "./returns.vue";
import { mockFetchRoutes } from "../../test/mock-fetch";
import { flushPromises } from "@vue/test-utils";
import { clearNuxtData } from "#imports";
import { STORE_CONTACT_ROUTE, expectSavedContact } from "../../test/store-contact";

const mountReturns = () => mountSuspended(ReturnsPage, { route: "/policies/returns" });

describe("Returns & exchange policy page", () => {
  it("sets out the 7-day policy and what makes an item returnable", async () => {
    const wrapper = await mountSuspended(ReturnsPage, { route: "/policies/returns" });
    const text = wrapper.text();

    expect(wrapper.find("h1").text()).toBe("Returns & exchange policy");
    expect(text).toContain("within 7 days of receiving it");
    expect(text).toContain(
      "in the same condition that you received it: unworn or unused, with its tags, and in its original packaging",
    );
    expect(text).toContain("receipt or proof of purchase");
  });

  it("explains how to ask for a return, and that unrequested returns aren't accepted", async () => {
    const wrapper = await mountSuspended(ReturnsPage, { route: "/policies/returns" });
    const text = wrapper.text();

    expect(text).toContain("return shipping label");
    expect(text).toContain(
      "Items sent back to us without first requesting a return will not be accepted.",
    );
    expect(text).toContain("You pay the courier charges for returns and exchanges.");
    expect(wrapper.find("a[href^='https://wa.me/923344695252']").exists()).toBe(true);
    expect(wrapper.find("a[href='mailto:kiranabarofficial@gmail.com']").exists()).toBe(true);
  });

  it("says how refunds are paid, and that the account must match the order", async () => {
    const wrapper = await mountSuspended(ReturnsPage, { route: "/policies/returns" });
    const text = wrapper.text();

    expect(text).toContain("bank transfer, JazzCash or Easypaisa");
    expect(text).toContain(
      "The account title and phone number must match the name and mobile number on your order.",
    );
  });

  it("opens with a band giving the title and when the policy was last updated", async () => {
    const wrapper = await mountReturns();

    const header = wrapper.get("[data-policy-hero]");
    expect(header.find("h1").text()).toBe("Returns & exchange policy");
    expect(header.text()).toContain("within 7 days of receiving them");
    expect(header.text()).toContain("Last updated 16 December 2026");
  });

  it("sums up the window, the condition and the refund methods at a glance", async () => {
    const wrapper = await mountReturns();

    expect(
      wrapper
        .findAll("[data-glance] > div")
        .map((item) => [item.find("dt").text(), item.find("dd").text()]),
    ).toEqual([
      ["Return window", "7 days"],
      ["Condition", "Unused, with tags"],
      ["Refunds by", "Bank, JazzCash or Easypaisa"],
    ]);
  });

  it("walks through a return, step by step, starting with asking first", async () => {
    const wrapper = await mountReturns();

    expect(wrapper.findAll("[data-return-steps] li h3").map((step) => step.text())).toEqual([
      "Ask us first",
      "We check your request",
      "Send it back",
      "Get your refund or exchange",
    ]);
  });

  it("ends with a WhatsApp message ready to start a return, and other help", async () => {
    const wrapper = await mountReturns();

    const help = wrapper.get("[data-return-help]");
    expect(help.find("h2").text()).toBe("Want to return something?");
    expect(help.findAll("a").map((link) => [link.text(), link.attributes("href")])).toEqual([
      [
        "Start a return on WhatsApp",
        "https://wa.me/923344695252?text=Hi%2C%20I'd%20like%20to%20return%20an%20item%20from%20order%20%23",
      ],
      ["Returns questions", "/faq#returns"],
      ["Contact us", "/contact"],
    ]);
  });

  it("shows the contact details saved in the admin", async () => {
    clearNuxtData("store-contact");
    mockFetchRoutes({ ...STORE_CONTACT_ROUTE });

    const wrapper = await mountSuspended(ReturnsPage, { route: "/policies/returns" });
    await flushPromises();

    expectSavedContact(wrapper, ["whatsapp", "phone", "email", "hours"]);
    clearNuxtData("store-contact");
  });
});
