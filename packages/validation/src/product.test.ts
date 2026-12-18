import { describe, expect, it } from "vitest";
import {
  adjustInventorySchema,
  createProductImageSchema,
  createProductSchema,
  createProductVariantSchema,
  productQuerySchema,
  productVariantAttributesSchema,
  STORE_CURRENCY,
  updateProductImageSchema,
  updateProductSchema,
  updateProductVariantSchema,
} from "./product";

const VALID_PRODUCT = {
  name: "Classic Tee",
  slug: "classic-tee",
  sku: "TSHIRT-001",
  price: "24.99",
};

describe("createProductSchema", () => {
  it("accepts a minimal valid product and defaults status/currency/quantity", () => {
    const result = createProductSchema.parse(VALID_PRODUCT);

    expect(result.status).toBe("DRAFT");
    expect(result.currency).toBe("PKR");
    expect(result.initialQuantity).toBe(0);
  });

  it("rejects a price with more than 2 decimal places", () => {
    expect(() => createProductSchema.parse({ ...VALID_PRODUCT, price: "24.999" })).toThrow();
  });

  it("rejects a non-numeric price", () => {
    expect(() => createProductSchema.parse({ ...VALID_PRODUCT, price: "free" })).toThrow();
  });

  it("rejects a salePrice that is not less than price", () => {
    expect(() =>
      createProductSchema.parse({ ...VALID_PRODUCT, price: "10.00", salePrice: "10.00" }),
    ).toThrow(/salePrice must be less than price/);
    expect(() =>
      createProductSchema.parse({ ...VALID_PRODUCT, price: "10.00", salePrice: "12.00" }),
    ).toThrow(/salePrice must be less than price/);
  });

  it("accepts a valid salePrice below price", () => {
    const result = createProductSchema.parse({
      ...VALID_PRODUCT,
      price: "24.99",
      salePrice: "19.99",
    });

    expect(result.salePrice).toBe("19.99");
  });

  it("accepts nested initial images", () => {
    const result = createProductSchema.parse({
      ...VALID_PRODUCT,
      images: [{ url: "https://cdn.example.com/a.jpg", isPrimary: true }],
    });

    expect(result.images).toHaveLength(1);
  });
});

describe("updateProductSchema", () => {
  it("allows a partial update with a single field", () => {
    expect(updateProductSchema.parse({ status: "ACTIVE" })).toEqual({ status: "ACTIVE" });
  });

  it("rejects salePrice >= price when both are present in the same update", () => {
    expect(() => updateProductSchema.parse({ price: "10.00", salePrice: "15.00" })).toThrow(
      /salePrice must be less than price/,
    );
  });

  it("allows updating salePrice alone (checked against the stored price in the service layer)", () => {
    expect(updateProductSchema.parse({ salePrice: "5.00" })).toEqual({ salePrice: "5.00" });
  });

  it("allows explicitly clearing collectionId", () => {
    expect(updateProductSchema.parse({ collectionId: null })).toEqual({ collectionId: null });
  });
});

describe("createProductImageSchema", () => {
  it("rejects an invalid URL", () => {
    expect(() => createProductImageSchema.parse({ url: "not-a-url" })).toThrow();
  });
});

describe("productQuerySchema", () => {
  it("lets staff narrow the list to what's running low", () => {
    expect(productQuerySchema.parse({ stock: "low" })).toMatchObject({ stock: "low" });
    expect(productQuerySchema.safeParse({ stock: "plenty" }).success).toBe(false);
  });

  it("applies pagination defaults", () => {
    expect(productQuerySchema.parse({})).toMatchObject({ page: 1, pageSize: 20 });
  });

  it("reads the onSale and newArrivals filters from query-string true/false", () => {
    expect(productQuerySchema.parse({ onSale: "true", newArrivals: "true" })).toMatchObject({
      onSale: true,
      newArrivals: true,
    });
    // "false" means false -- not a truthy non-empty string.
    expect(productQuerySchema.parse({ onSale: "false", newArrivals: "false" })).toMatchObject({
      onSale: false,
      newArrivals: false,
    });
    expect(productQuerySchema.parse({})).not.toHaveProperty("onSale");
  });

  it("rejects a filter value that isn't a yes/no", () => {
    expect(() => productQuerySchema.parse({ onSale: "maybe" })).toThrow();
  });
});

describe("productVariantAttributesSchema", () => {
  it("accepts a valid attribute map", () => {
    expect(productVariantAttributesSchema.parse({ color: "Red", size: "M" })).toEqual({
      color: "Red",
      size: "M",
    });
  });

  it("rejects an empty attribute map", () => {
    expect(() => productVariantAttributesSchema.parse({})).toThrow(
      /At least one attribute is required/,
    );
  });

  it("rejects more than 10 attributes", () => {
    const attributes = Object.fromEntries(
      Array.from({ length: 11 }, (_, i) => [`key${i}`, `value${i}`]),
    );
    expect(() => productVariantAttributesSchema.parse(attributes)).toThrow(
      /At most 10 attributes are allowed/,
    );
  });
});

const VALID_VARIANT = {
  sku: "TSHIRT-001-RED-M",
  price: "24.99",
  attributes: { color: "Red", size: "M" },
};

describe("createProductVariantSchema", () => {
  it("accepts a minimal valid variant and defaults status/currency/quantity", () => {
    const result = createProductVariantSchema.parse(VALID_VARIANT);

    expect(result.status).toBe("ACTIVE");
    expect(result.currency).toBe("PKR");
    expect(result.initialQuantity).toBe(0);
  });

  it("rejects a salePrice that is not less than price", () => {
    expect(() =>
      createProductVariantSchema.parse({ ...VALID_VARIANT, price: "10.00", salePrice: "10.00" }),
    ).toThrow(/salePrice must be less than price/);
  });

  it("rejects a variant with no attributes", () => {
    expect(() => createProductVariantSchema.parse({ ...VALID_VARIANT, attributes: {} })).toThrow();
  });
});

describe("updateProductVariantSchema", () => {
  it("allows a partial update with a single field", () => {
    expect(updateProductVariantSchema.parse({ status: "ARCHIVED" })).toEqual({
      status: "ARCHIVED",
    });
  });

  it("rejects salePrice >= price when both are present in the same update", () => {
    expect(() => updateProductVariantSchema.parse({ price: "10.00", salePrice: "15.00" })).toThrow(
      /salePrice must be less than price/,
    );
  });
});

describe("adjustInventorySchema", () => {
  it("requires version", () => {
    expect(() => adjustInventorySchema.parse({ quantityAvailable: 10 })).toThrow();
  });

  it("accepts a valid adjustment", () => {
    const result = adjustInventorySchema.parse({ quantityAvailable: 10, version: 3 });

    expect(result).toEqual({ quantityAvailable: 10, version: 3 });
  });
});

describe("store currency (single currency for the MVP)", () => {
  it("exports PKR as the store currency", () => {
    expect(STORE_CURRENCY).toBe("PKR");
  });

  it.each([
    ["createProductSchema", createProductSchema, VALID_PRODUCT],
    ["updateProductSchema", updateProductSchema, {}],
    ["createProductVariantSchema", createProductVariantSchema, VALID_VARIANT],
    ["updateProductVariantSchema", updateProductVariantSchema, {}],
  ] as const)("%s rejects any other currency", (_name, schema, base) => {
    for (const currency of ["EUR", "USD"]) {
      const result = schema.safeParse({ ...base, currency });

      expect(result.success).toBe(false);
      expect(result.error?.issues[0]).toMatchObject({
        path: ["currency"],
        message: "Only PKR is supported",
      });
    }
  });

  it.each([
    ["createProductSchema", createProductSchema, VALID_PRODUCT],
    ["updateProductSchema", updateProductSchema, {}],
    ["createProductVariantSchema", createProductVariantSchema, VALID_VARIANT],
    ["updateProductVariantSchema", updateProductVariantSchema, {}],
  ] as const)("%s accepts the store currency case-insensitively", (_name, schema, base) => {
    expect(schema.parse({ ...base, currency: " pkr " }).currency).toBe("PKR");
  });
});

describe("clearing optional fields on update (null = clear, omitted = leave unchanged)", () => {
  it("updateProductSchema accepts null for salePrice and description", () => {
    expect(updateProductSchema.parse({ salePrice: null, description: null })).toEqual({
      salePrice: null,
      description: null,
    });
  });

  it("updateProductVariantSchema accepts null for salePrice", () => {
    expect(updateProductVariantSchema.parse({ salePrice: null })).toEqual({ salePrice: null });
  });

  it("updateProductImageSchema accepts null for altText and variantId", () => {
    expect(updateProductImageSchema.parse({ altText: null, variantId: null })).toEqual({
      altText: null,
      variantId: null,
    });
  });

  it("allows lowering price while clearing salePrice in the same update", () => {
    expect(updateProductSchema.parse({ price: "10.00", salePrice: null })).toEqual({
      price: "10.00",
      salePrice: null,
    });
  });

  it("still rejects null on create, where there is nothing to clear", () => {
    expect(createProductSchema.safeParse({ ...VALID_PRODUCT, salePrice: null }).success).toBe(
      false,
    );
    expect(createProductSchema.safeParse({ ...VALID_PRODUCT, description: null }).success).toBe(
      false,
    );
  });
});
