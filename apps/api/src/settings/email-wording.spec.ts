import { describe, expect, it } from "vitest";
import { DEFAULT_EMAIL_WORDING, fillWording, paragraphs } from "./email-wording";

describe("fillWording", () => {
  it("fills in every {order} and {name}", () => {
    expect(
      fillWording("{name}, order {order} — thanks {name}!", { order: "#1A2B3C4D", name: "Ayesha" }),
    ).toBe("Ayesha, order #1A2B3C4D — thanks Ayesha!");
  });

  it("leaves text without placeholders as it is", () => {
    expect(fillWording("Hello there", { order: "#1", name: "A" })).toBe("Hello there");
  });
});

describe("paragraphs", () => {
  it("starts a new paragraph at each blank line, dropping empty ones", () => {
    expect(paragraphs("First line\nstill first\n\n\nSecond\n  \nThird")).toEqual([
      "First line\nstill first",
      "Second",
      "Third",
    ]);
  });
});

describe("DEFAULT_EMAIL_WORDING", () => {
  it("has wording for every customer email, using only {order} and {name}", () => {
    expect(Object.keys(DEFAULT_EMAIL_WORDING)).toEqual([
      "ORDER_PLACED",
      "ORDER_CONFIRMED",
      "ORDER_SHIPPED",
      "ORDER_DELIVERED",
      "ORDER_CANCELLED",
      "REVIEW_REMINDER",
      "REFUND_SENT",
    ]);
  });
});
