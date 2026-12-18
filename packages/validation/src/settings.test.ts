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
        lowStockThreshold: 5,
      }),
    ).toEqual({
      shippingFee: "250",
      freeShippingThreshold: "5000.00",
      cashOnDeliveryLimit: "50000",
      autoConfirmTrusted: true,
      lowStockThreshold: 5,
    });
  });

  it("turns a blank threshold or limit into null (switched off)", () => {
    expect(
      checkoutSettingsSchema.parse({
        shippingFee: "0",
        freeShippingThreshold: "",
        cashOnDeliveryLimit: null,
        autoConfirmTrusted: true,
        lowStockThreshold: 5,
      }),
    ).toEqual({
      shippingFee: "0",
      freeShippingThreshold: null,
      cashOnDeliveryLimit: null,
      autoConfirmTrusted: true,
      lowStockThreshold: 5,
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
          lowStockThreshold: 5,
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
      lowStockThreshold: 5,
    });
    expect(result.error?.issues[0]?.message).toBe("Set a limit above zero, or leave it blank");
  });

  it("takes whether returning customers with a clean record are confirmed automatically", () => {
    const base = {
      shippingFee: "300",
      freeShippingThreshold: null,
      cashOnDeliveryLimit: null,
      lowStockThreshold: 5,
    };

    expect(checkoutSettingsSchema.parse({ ...base, autoConfirmTrusted: false })).toMatchObject({
      autoConfirmTrusted: false,
      lowStockThreshold: 5,
    });
    // Required: leaving it out must never switch it back on.
    expect(checkoutSettingsSchema.safeParse(base).success).toBe(false);
    expect(checkoutSettingsSchema.safeParse({ ...base, autoConfirmTrusted: "yes" }).success).toBe(
      false,
    );
  });

  it("takes the stock level at which staff are warned, a whole number from 1 to 1000", () => {
    const base = {
      shippingFee: "300",
      freeShippingThreshold: null,
      cashOnDeliveryLimit: null,
      autoConfirmTrusted: true,
    };

    expect(checkoutSettingsSchema.parse({ ...base, lowStockThreshold: 10 })).toMatchObject({
      lowStockThreshold: 10,
    });
    // From a form field, as text.
    expect(checkoutSettingsSchema.parse({ ...base, lowStockThreshold: "3" })).toMatchObject({
      lowStockThreshold: 3,
    });
    // Required: leaving it out must never reset it.
    expect(checkoutSettingsSchema.safeParse(base).success).toBe(false);
    for (const bad of [0, 1001, 2.5, "abc"]) {
      expect(checkoutSettingsSchema.safeParse({ ...base, lowStockThreshold: bad }).success).toBe(
        false,
      );
    }
  });
});
