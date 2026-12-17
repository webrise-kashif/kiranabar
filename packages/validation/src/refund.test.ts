import { describe, expect, it } from "vitest";
import { REFUND_METHODS, refundSchema } from "./refund";

const ITEM = "01938a4b-0000-7000-8000-000000000001";
const OTHER = "01938a4b-0000-7000-8000-000000000002";

const errorsFor = (input: unknown) => {
  const result = refundSchema.safeParse(input);
  return result.success ? {} : result.error.flatten().fieldErrors;
};

describe("refundSchema", () => {
  it("takes an amount, how it was paid back, a reference, and the items that came back", () => {
    expect(
      refundSchema.parse({
        amount: "1500",
        method: "JAZZCASH",
        reference: "  TX-88213  ",
        items: [{ orderItemId: ITEM, quantity: 1 }],
      }),
    ).toEqual({
      amount: "1500",
      method: "JAZZCASH",
      reference: "TX-88213",
      items: [{ orderItemId: ITEM, quantity: 1 }],
    });
  });

  it("pays back by bank transfer, JazzCash or Easypaisa", () => {
    expect(REFUND_METHODS).toEqual(["BANK_TRANSFER", "JAZZCASH", "EASYPAISA"]);
    expect(errorsFor({ amount: "10", method: "CASH" }).method).toBeDefined();
  });

  it("allows a refund with no reference and no items back (e.g. a goodwill refund)", () => {
    expect(
      refundSchema.parse({ amount: "200.50", method: "BANK_TRANSFER", reference: "" }),
    ).toEqual({ amount: "200.50", method: "BANK_TRANSFER", reference: null, items: [] });
  });

  it("needs an amount above zero, in rupees and paisa", () => {
    expect(errorsFor({ amount: "0", method: "EASYPAISA" }).amount).toEqual([
      "Enter an amount above zero",
    ]);
    expect(errorsFor({ amount: "12.345", method: "EASYPAISA" }).amount).toBeDefined();
    expect(errorsFor({ amount: "-5", method: "EASYPAISA" }).amount).toBeDefined();
  });

  it("counts each item that came back at least once, listing it only once", () => {
    expect(
      errorsFor({ amount: "10", method: "JAZZCASH", items: [{ orderItemId: ITEM, quantity: 0 }] })
        .items,
    ).toBeDefined();
    expect(
      errorsFor({
        amount: "10",
        method: "JAZZCASH",
        items: [
          { orderItemId: ITEM, quantity: 1 },
          { orderItemId: ITEM, quantity: 1 },
        ],
      }).items,
    ).toEqual(["List each item once"]);
    expect(
      refundSchema.safeParse({
        amount: "10",
        method: "JAZZCASH",
        items: [
          { orderItemId: ITEM, quantity: 1 },
          { orderItemId: OTHER, quantity: 2 },
        ],
      }).success,
    ).toBe(true);
  });

  it("keeps the reference short", () => {
    expect(
      errorsFor({ amount: "10", method: "JAZZCASH", reference: "x".repeat(101) }).reference,
    ).toEqual(["Keep it to 100 characters or fewer"]);
  });
});
