import { mountSuspended } from "@nuxt/test-utils/runtime";
import { describe, expect, it } from "vitest";
import ReturnsPage from "./returns.vue";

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
});
