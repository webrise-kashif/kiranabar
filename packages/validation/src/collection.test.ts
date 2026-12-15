import { describe, expect, it } from "vitest";
import {
  collectionQuerySchema,
  createCollectionSchema,
  updateCollectionSchema,
} from "./collection";

describe("createCollectionSchema", () => {
  it("accepts a minimal valid collection and defaults status to DRAFT", () => {
    const result = createCollectionSchema.parse({ name: "Apparel", slug: "apparel" });

    expect(result.status).toBe("DRAFT");
  });

  it("lowercases and trims the slug", () => {
    const result = createCollectionSchema.parse({ name: "Apparel", slug: " Apparel " });

    expect(result.slug).toBe("apparel");
  });

  it("rejects a slug with invalid characters", () => {
    expect(() => createCollectionSchema.parse({ name: "Apparel", slug: "Apparel_1!" })).toThrow();
  });

  it("rejects a missing name", () => {
    expect(() => createCollectionSchema.parse({ slug: "apparel" })).toThrow();
  });

  it("accepts an optional parentId", () => {
    const result = createCollectionSchema.parse({
      name: "Shirts",
      slug: "shirts",
      parentId: "123e4567-e89b-12d3-a456-426614174000",
    });

    expect(result.parentId).toBe("123e4567-e89b-12d3-a456-426614174000");
  });
});

describe("collection imageUrl", () => {
  const base = { name: "Rings", slug: "rings" };

  it("accepts an http(s) image URL on create", () => {
    expect(
      createCollectionSchema.parse({ ...base, imageUrl: "https://images.example.com/rings.jpg" })
        .imageUrl,
    ).toBe("https://images.example.com/rings.jpg");
  });

  it("rejects something that isn't an http(s) URL", () => {
    for (const imageUrl of ["not a url", "javascript:alert(1)", "ftp://host/rings.jpg"]) {
      expect(createCollectionSchema.safeParse({ ...base, imageUrl }).success).toBe(false);
    }
  });

  it("accepts null on update to remove the image", () => {
    expect(updateCollectionSchema.parse({ imageUrl: null })).toEqual({ imageUrl: null });
  });
});

describe("updateCollectionSchema", () => {
  it("allows a partial update", () => {
    expect(updateCollectionSchema.parse({ status: "ACTIVE" })).toEqual({ status: "ACTIVE" });
  });

  it("never injects create's default status into an update that doesn't mention it", () => {
    // Otherwise every rename would silently reset an ACTIVE collection to DRAFT.
    expect(updateCollectionSchema.parse({ name: "Renamed" })).toEqual({ name: "Renamed" });
  });

  it("accepts null to clear description and parentId (moving a collection to the top level)", () => {
    expect(updateCollectionSchema.parse({ description: null, parentId: null })).toEqual({
      description: null,
      parentId: null,
    });
  });

  it("still rejects null on create, where there is nothing to clear", () => {
    const base = { name: "Apparel", slug: "apparel" };

    expect(createCollectionSchema.safeParse({ ...base, description: null }).success).toBe(false);
    expect(createCollectionSchema.safeParse({ ...base, parentId: null }).success).toBe(false);
  });
});

describe("collectionQuerySchema", () => {
  it("applies pagination defaults and allows optional filters", () => {
    const result = collectionQuerySchema.parse({});

    expect(result).toMatchObject({ page: 1, pageSize: 20 });
  });
});
