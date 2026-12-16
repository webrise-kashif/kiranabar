import { describe, expect, it } from "vitest";
import { createSlideSchema, reorderSlidesSchema, updateSlideSchema } from "./slide";

const IMAGE = "http://localhost:7070/kiranabar-images/images/sale.jpg";
const ID_1 = "123e4567-e89b-12d3-a456-426614174000";
const ID_2 = "123e4567-e89b-12d3-a456-426614174001";

describe("createSlideSchema", () => {
  it("needs only an image, and is shown by default", () => {
    const slide = createSlideSchema.parse({ imageUrl: IMAGE });

    expect(slide).toEqual({ imageUrl: IMAGE, isActive: true });
  });

  it("rejects a slide without an image, or with a non-http image URL", () => {
    expect(() => createSlideSchema.parse({})).toThrow();
    expect(() => createSlideSchema.parse({ imageUrl: "javascript:alert(1)" })).toThrow();
  });

  it("accepts the full slide: phone image, text, button, and schedule", () => {
    const slide = createSlideSchema.parse({
      imageUrl: IMAGE,
      mobileImageUrl: IMAGE,
      heading: "  Winter sale  ",
      text: "Up to 50% off",
      buttonLabel: "Shop now",
      buttonUrl: "/products",
      isActive: false,
      startsAt: "2026-12-20T00:00:00.000Z",
      endsAt: "2026-12-31T19:00:00.000Z",
    });

    expect(slide).toMatchObject({ heading: "Winter sale", isActive: false });
  });

  it("links the button to a page on the store or an http(s) URL, nothing else", () => {
    for (const buttonUrl of ["/collections/rings", "https://example.com/sale"]) {
      expect(() =>
        createSlideSchema.parse({ imageUrl: IMAGE, buttonLabel: "Go", buttonUrl }),
      ).not.toThrow();
    }
    for (const buttonUrl of ["//evil.example", "javascript:alert(1)", "products"]) {
      expect(() =>
        createSlideSchema.parse({ imageUrl: IMAGE, buttonLabel: "Go", buttonUrl }),
      ).toThrow();
    }
  });

  it("needs both a button label and a link, or neither", () => {
    expect(() => createSlideSchema.parse({ imageUrl: IMAGE, buttonLabel: "Shop" })).toThrow(
      /button needs both/i,
    );
    expect(() => createSlideSchema.parse({ imageUrl: IMAGE, buttonUrl: "/products" })).toThrow(
      /button needs both/i,
    );
  });

  it("rejects an end date that isn't after the start date", () => {
    expect(() =>
      createSlideSchema.parse({
        imageUrl: IMAGE,
        startsAt: "2026-12-20T00:00:00.000Z",
        endsAt: "2026-12-20T00:00:00.000Z",
      }),
    ).toThrow(/end.*after.*start/i);
  });

  it("rejects a date that isn't an ISO date-time", () => {
    expect(() => createSlideSchema.parse({ imageUrl: IMAGE, startsAt: "next friday" })).toThrow();
  });
});

describe("updateSlideSchema", () => {
  it("accepts a partial update without defaulting isActive", () => {
    expect(updateSlideSchema.parse({ heading: "New" })).toEqual({ heading: "New" });
  });

  it("clears optional fields with null, but never the main image", () => {
    const update = updateSlideSchema.parse({ heading: null, startsAt: null, mobileImageUrl: null });
    expect(update).toEqual({ heading: null, startsAt: null, mobileImageUrl: null });

    expect(() => updateSlideSchema.parse({ imageUrl: null })).toThrow();
  });
});

describe("reorderSlidesSchema", () => {
  it("takes slide ids in their new order", () => {
    expect(reorderSlidesSchema.parse({ ids: [ID_2, ID_1] })).toEqual({ ids: [ID_2, ID_1] });
  });

  it("rejects an empty list, repeated ids, or non-uuid ids", () => {
    expect(() => reorderSlidesSchema.parse({ ids: [] })).toThrow();
    expect(() => reorderSlidesSchema.parse({ ids: [ID_1, ID_1] })).toThrow();
    expect(() => reorderSlidesSchema.parse({ ids: ["slide-1"] })).toThrow();
  });
});
