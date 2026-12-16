import { describe, expect, it } from "vitest";
import { checkoutSettingsSchema } from "./settings";

describe("checkoutSettingsSchema", () => {
  it("accepts a delivery fee, a free-delivery threshold and a cash-on-delivery limit", () => {
    expect(
      checkoutSettingsSchema.parse({
        shippingFee: "250",
        freeShippingThreshold: "5000.00",
        cashOnDeliveryLimit: "50000",
      }),
    ).toEqual({
      shippingFee: "250",
      freeShippingThreshold: "5000.00",
      cashOnDeliveryLimit: "50000",
    });
  });

  it("turns a blank threshold or limit into null (switched off)", () => {
    expect(
      checkoutSettingsSchema.parse({
        shippingFee: "0",
        freeShippingThreshold: "",
        cashOnDeliveryLimit: null,
      }),
    ).toEqual({ shippingFee: "0", freeShippingThreshold: null, cashOnDeliveryLimit: null });
  });

  it("rejects amounts that aren't money", () => {
    for (const shippingFee of ["-1", "abc", "1.234", ""]) {
      expect(
        checkoutSettingsSchema.safeParse({
          shippingFee,
          freeShippingThreshold: null,
          cashOnDeliveryLimit: null,
        }).success,
      ).toBe(false);
    }
  });

  it("rejects a cash-on-delivery limit of zero, which would block every order", () => {
    const result = checkoutSettingsSchema.safeParse({
      shippingFee: "0",
      freeShippingThreshold: null,
      cashOnDeliveryLimit: "0",
    });
    expect(result.error?.issues[0]?.message).toBe("Set a limit above zero, or leave it blank");
  });
});
