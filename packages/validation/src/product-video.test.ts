import { describe, expect, it } from "vitest";
import {
  createProductSchema,
  productVideoUrlSchema,
  updateProductSchema,
  youtubeVideoId,
} from "./product";

const ID = "dQw4w9WgXcQ";

describe("youtubeVideoId", () => {
  it.each([
    `https://www.youtube.com/watch?v=${ID}`,
    `https://youtube.com/watch?v=${ID}&t=42s`,
    `https://m.youtube.com/watch?v=${ID}`,
    `https://youtu.be/${ID}?si=abc123`,
    `https://www.youtube.com/shorts/${ID}`,
    `https://www.youtube.com/embed/${ID}`,
    `https://www.youtube-nocookie.com/embed/${ID}`,
  ])("finds the video in %s", (url) => {
    expect(youtubeVideoId(url)).toBe(ID);
  });

  it.each([
    "https://vimeo.com/123456",
    `https://evil.example/youtube.com/watch?v=${ID}`,
    `https://youtube.com.evil.example/watch?v=${ID}`,
    "https://www.youtube.com/watch?v=short",
    "https://www.youtube.com/@kiranabar",
    "not a link",
  ])("finds none in %s", (url) => {
    expect(youtubeVideoId(url)).toBeNull();
  });
});

describe("productVideoUrlSchema", () => {
  it("accepts a YouTube link", () => {
    expect(productVideoUrlSchema.parse(` https://youtu.be/${ID} `)).toBe(`https://youtu.be/${ID}`);
  });

  it("accepts an uploaded MP4 or WebM video", () => {
    const uploaded = "http://localhost:7070/kiranabar-images/videos/0b6f.mp4";
    expect(productVideoUrlSchema.parse(uploaded)).toBe(uploaded);
    expect(productVideoUrlSchema.parse("https://cdn.kiranabar.pk/videos/a.webm")).toBeTruthy();
  });

  it.each([
    "https://kiranabar.pk/some-page",
    "https://vimeo.com/123456",
    "javascript:alert(1)//.mp4",
    "ftp://files.example/v.mp4",
    "",
  ])("rejects %s", (url) => {
    const result = productVideoUrlSchema.safeParse(url);
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe(
      "Paste a YouTube link, or upload an MP4 or WebM video",
    );
  });
});

describe("a product's video", () => {
  const PRODUCT = { name: "Tee", slug: "tee", sku: "TEE-1", price: "100.00" };

  it("is optional when creating a product", () => {
    expect(createProductSchema.parse(PRODUCT).videoUrl).toBeUndefined();
    expect(
      createProductSchema.parse({ ...PRODUCT, videoUrl: `https://youtu.be/${ID}` }).videoUrl,
    ).toBe(`https://youtu.be/${ID}`);
    expect(createProductSchema.safeParse({ ...PRODUCT, videoUrl: "https://x.pk/a" }).success).toBe(
      false,
    );
  });

  it("can be changed, or removed with null", () => {
    expect(updateProductSchema.parse({ videoUrl: null })).toEqual({ videoUrl: null });
    expect(updateProductSchema.parse({ videoUrl: `https://youtu.be/${ID}` }).videoUrl).toBe(
      `https://youtu.be/${ID}`,
    );
    expect(updateProductSchema.safeParse({ videoUrl: "https://x.pk/a" }).success).toBe(false);
  });
});
