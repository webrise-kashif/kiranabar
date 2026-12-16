import { describe, expect, it } from "vitest";
import {
  billingAddressSchema,
  checkoutSchema,
  orderQuerySchema,
  PAKISTAN_PROVINCES,
  pakistanMobileSchema,
  shippingAddressSchema,
  trackOrderSchema,
  updateOrderStatusSchema,
} from "./order";

const VALID_ADDRESS = {
  recipientName: "Ayesha Khan",
  phone: "0300 1234567",
  line1: "House 12, Street 4, Gulberg III",
  city: "Lahore",
  state: "Punjab",
};

describe("pakistanMobileSchema", () => {
  it.each([
    // What a shopper types after the store's fixed "+92".
    ["300 1234567", "+923001234567"],
    ["3001234567", "+923001234567"],
    // The local spelling, with its leading 0.
    ["03001234567", "+923001234567"],
    ["0300-1234567", "+923001234567"],
    // Already international.
    ["+92 300 1234567", "+923001234567"],
    ["923001234567", "+923001234567"],
    ["0092-300-1234567", "+923001234567"],
  ])("accepts %s as %s", (input, normalized) => {
    expect(pakistanMobileSchema.parse(input)).toBe(normalized);
  });

  it.each([
    "",
    "042 35761234",
    "300123456",
    "30012345678",
    "4001234567",
    "+1 300 1234567",
    "phone",
  ])("rejects %s", (input) => {
    const result = pakistanMobileSchema.safeParse(input);
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe(
      "Enter a Pakistani mobile number, e.g. 300 1234567",
    );
  });
});

describe("shippingAddressSchema", () => {
  it("accepts a Pakistani address, normalizing the phone and defaulting the country to PK", () => {
    const result = shippingAddressSchema.parse(VALID_ADDRESS);

    expect(result).toEqual({
      recipientName: "Ayesha Khan",
      phone: "+923001234567",
      line1: "House 12, Street 4, Gulberg III",
      city: "Lahore",
      state: "Punjab",
      country: "PK",
    });
  });

  it("requires a mobile number (cash on delivery needs one)", () => {
    const { phone: _phone, ...rest } = VALID_ADDRESS;

    expect(shippingAddressSchema.safeParse(rest).success).toBe(false);
  });

  it("accepts every province and territory, and nothing else", () => {
    for (const state of PAKISTAN_PROVINCES) {
      expect(shippingAddressSchema.parse({ ...VALID_ADDRESS, state }).state).toBe(state);
    }
    const result = shippingAddressSchema.safeParse({ ...VALID_ADDRESS, state: "IL" });
    expect(result.error?.issues[0]?.message).toBe("Choose a province");
  });

  it("makes the postal code optional, but checks it's 5 digits when given", () => {
    expect(shippingAddressSchema.parse({ ...VALID_ADDRESS, postalCode: "54000" }).postalCode).toBe(
      "54000",
    );
    expect(shippingAddressSchema.parse({ ...VALID_ADDRESS, postalCode: " " }).postalCode).toBe(
      undefined,
    );
    expect(shippingAddressSchema.safeParse({ ...VALID_ADDRESS, postalCode: "5400" }).success).toBe(
      false,
    );
  });

  it("only delivers within Pakistan", () => {
    expect(shippingAddressSchema.parse({ ...VALID_ADDRESS, country: "pk" }).country).toBe("PK");
    const result = shippingAddressSchema.safeParse({ ...VALID_ADDRESS, country: "US" });
    expect(result.error?.issues[0]?.message).toBe("We only deliver within Pakistan");
  });

  it("rejects a missing name, address or city", () => {
    for (const key of ["recipientName", "line1", "city"] as const) {
      expect(shippingAddressSchema.safeParse({ ...VALID_ADDRESS, [key]: " " }).success).toBe(false);
    }
  });

  it("keeps an optional second address line, dropping a blank one", () => {
    expect(
      shippingAddressSchema.parse({ ...VALID_ADDRESS, line2: "Near Liberty Market" }).line2,
    ).toBe("Near Liberty Market");
    expect(shippingAddressSchema.parse({ ...VALID_ADDRESS, line2: "" }).line2).toBe(undefined);
  });
});

describe("billingAddressSchema", () => {
  const { phone: _phone, ...BILLING } = VALID_ADDRESS;

  it("takes the same address as delivery, with the mobile number optional", () => {
    expect(billingAddressSchema.parse({ ...BILLING, postalCode: "54000" })).toEqual({
      recipientName: "Ayesha Khan",
      line1: "House 12, Street 4, Gulberg III",
      city: "Lahore",
      state: "Punjab",
      postalCode: "54000",
      country: "PK",
    });
  });

  it("normalizes a billing mobile number the same way, and drops a blank one", () => {
    expect(billingAddressSchema.parse({ ...BILLING, phone: "321 7654321" }).phone).toBe(
      "+923217654321",
    );
    expect(billingAddressSchema.parse({ ...BILLING, phone: " " }).phone).toBeUndefined();
    expect(
      billingAddressSchema.safeParse({ ...BILLING, phone: "12345" }).error?.issues[0]?.message,
    ).toBe("Enter a Pakistani mobile number, e.g. 300 1234567");
  });

  it("checks it the same way as a delivery address", () => {
    expect(billingAddressSchema.safeParse({ ...BILLING, state: "IL" }).success).toBe(false);
    expect(billingAddressSchema.safeParse({ ...BILLING, city: " " }).success).toBe(false);
    expect(billingAddressSchema.safeParse({ ...BILLING, country: "US" }).success).toBe(false);
  });
});

describe("checkoutSchema", () => {
  it("requires a shippingAddress", () => {
    expect(() => checkoutSchema.parse({})).toThrow();
  });

  it("defaults the payment method to cash on delivery", () => {
    const result = checkoutSchema.parse({ shippingAddress: VALID_ADDRESS });

    expect(result.paymentMethod).toBe("CASH_ON_DELIVERY");
    expect(result.email).toBeUndefined();
  });

  it("takes a billing address only when it's different from delivery", () => {
    const { phone: _phone, ...billing } = VALID_ADDRESS;

    expect(checkoutSchema.parse({ shippingAddress: VALID_ADDRESS }).billingAddress).toBeUndefined();
    expect(
      checkoutSchema.parse({
        shippingAddress: VALID_ADDRESS,
        billingAddress: { ...billing, city: "Karachi", state: "Sindh" },
      }).billingAddress,
    ).toMatchObject({ city: "Karachi", state: "Sindh", country: "PK" });
    expect(
      checkoutSchema.safeParse({
        shippingAddress: VALID_ADDRESS,
        billingAddress: { ...billing, line1: "" },
      }).success,
    ).toBe(false);
  });

  it("rejects a payment method the store doesn't offer", () => {
    expect(
      checkoutSchema.safeParse({ shippingAddress: VALID_ADDRESS, paymentMethod: "CARD" }).success,
    ).toBe(false);
  });

  it("takes a guest's email, trimmed and lowercased, and rejects a bad one", () => {
    expect(
      checkoutSchema.parse({ shippingAddress: VALID_ADDRESS, email: " Ayesha@Example.com " }).email,
    ).toBe("ayesha@example.com");
    const result = checkoutSchema.safeParse({ shippingAddress: VALID_ADDRESS, email: "nope" });
    expect(result.error?.issues[0]?.message).toBe("Enter a valid email address");
  });
});

describe("orderQuerySchema", () => {
  it("defaults page/pageSize and allows an absent userId and status", () => {
    const result = orderQuerySchema.parse({});

    expect(result).toEqual({ page: 1, pageSize: 20 });
  });

  it("accepts a valid userId", () => {
    const result = orderQuerySchema.parse({ userId: "01a05d22-3f6c-70f0-8cde-43b0772dd15b" });

    expect(result.userId).toBe("01a05d22-3f6c-70f0-8cde-43b0772dd15b");
  });

  it("rejects a userId that isn't a UUID", () => {
    expect(() => orderQuerySchema.parse({ userId: "not-a-uuid" })).toThrow();
  });

  it("filters by status", () => {
    expect(orderQuerySchema.parse({ status: "PLACED" }).status).toBe("PLACED");
    expect(orderQuerySchema.safeParse({ status: "PAID" }).success).toBe(false);
  });
});

describe("updateOrderStatusSchema", () => {
  it.each(["CONFIRMED", "SHIPPED", "DELIVERED", "CANCELLED", "RETURNED"])(
    "accepts %s",
    (status) => {
      expect(updateOrderStatusSchema.parse({ status }).status).toBe(status);
    },
  );

  it.each(["PLACED", "PAID", "REFUNDED"])("rejects %s", (status) => {
    expect(() => updateOrderStatusSchema.parse({ status })).toThrow();
  });
});

describe("trackOrderSchema", () => {
  it.each(["#1A2B3C4D", "1a2b3c4d", " #1a2b3c4d ", "# 1A2B 3C4D"])(
    "reads the order number %s as the id's last 8 hex digits",
    (reference) => {
      expect(trackOrderSchema.parse({ reference, phone: "300 1234567" })).toEqual({
        reference: "1a2b3c4d",
        phone: "+923001234567",
      });
    },
  );

  it.each(["", "#1A2B3C", "#1A2B3C4D5", "#ZZZZZZZZ"])(
    "rejects the order number %s",
    (reference) => {
      const result = trackOrderSchema.safeParse({ reference, phone: "300 1234567" });
      expect(result.error?.issues[0]?.message).toBe("Enter your order number, e.g. #1A2B3C4D");
    },
  );

  it("needs the order's mobile number", () => {
    expect(trackOrderSchema.safeParse({ reference: "#1A2B3C4D", phone: "12" }).success).toBe(false);
  });
});
