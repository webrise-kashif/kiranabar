import { describe, expect, it } from "vitest";
import { checkoutSettingsSchema } from "./settings";

describe("checkoutSettingsSchema", () => {
  it("accepts a delivery fee, a free-delivery threshold and a cash-on-delivery limit", () => {
    expect(
      checkoutSettingsSchema.parse({
        shippingFee: "250",
        freeShippingThreshold: "5000.00",
        cashOnDeliveryLimit: "50000",
        autoConfirmTrusted: true,
      }),
    ).toEqual({
      shippingFee: "250",
      freeShippingThreshold: "5000.00",
      cashOnDeliveryLimit: "50000",
      autoConfirmTrusted: true,
    });
  });

  it("turns a blank threshold or limit into null (switched off)", () => {
    expect(
      checkoutSettingsSchema.parse({
        shippingFee: "0",
        freeShippingThreshold: "",
        cashOnDeliveryLimit: null,
        autoConfirmTrusted: true,
      }),
    ).toEqual({
      shippingFee: "0",
      freeShippingThreshold: null,
      cashOnDeliveryLimit: null,
      autoConfirmTrusted: true,
    });
  });

  it("rejects amounts that aren't money", () => {
    for (const shippingFee of ["-1", "abc", "1.234", ""]) {
      expect(
        checkoutSettingsSchema.safeParse({
          shippingFee,
          freeShippingThreshold: null,
          cashOnDeliveryLimit: null,
          autoConfirmTrusted: true,
        }).success,
      ).toBe(false);
    }
  });

  it("rejects a cash-on-delivery limit of zero, which would block every order", () => {
    const result = checkoutSettingsSchema.safeParse({
      shippingFee: "0",
      freeShippingThreshold: null,
      cashOnDeliveryLimit: "0",
      autoConfirmTrusted: true,
    });
    expect(result.error?.issues[0]?.message).toBe("Set a limit above zero, or leave it blank");
  });

  it("takes whether returning customers with a clean record are confirmed automatically", () => {
    const base = { shippingFee: "300", freeShippingThreshold: null, cashOnDeliveryLimit: null };

    expect(checkoutSettingsSchema.parse({ ...base, autoConfirmTrusted: false })).toMatchObject({
      autoConfirmTrusted: false,
    });
    // Required: leaving it out must never switch it back on.
    expect(checkoutSettingsSchema.safeParse(base).success).toBe(false);
    expect(checkoutSettingsSchema.safeParse({ ...base, autoConfirmTrusted: "yes" }).success).toBe(
      false,
    );
  });
});
