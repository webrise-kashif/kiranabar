import { describe, expect, it } from "vitest";
import { addWishlistItemSchema } from "./wishlist";

describe("addWishlistItemSchema", () => {
  it("accepts a product id", () => {
    const productId = "01a2790f-e7ee-7675-b330-a758116dd43d";

    expect(addWishlistItemSchema.parse({ productId })).toEqual({ productId });
  });

  it("rejects a missing or malformed product id", () => {
    expect(addWishlistItemSchema.safeParse({}).success).toBe(false);
    expect(addWishlistItemSchema.safeParse({ productId: "classic-tee" }).success).toBe(false);
  });
});
