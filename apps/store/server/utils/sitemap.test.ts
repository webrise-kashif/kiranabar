import { describe, expect, it } from "vitest";
import { robotsTxt, sitemapXml } from "./sitemap";

describe("sitemapXml", () => {
  it("lists each page with when it last changed", () => {
    const xml = sitemapXml([
      { loc: "https://kiranabar.pk/" },
      { loc: "https://kiranabar.pk/products/gold-bangle", lastmod: "2026-12-10T08:30:00.000Z" },
    ]);

    expect(xml).toBe(
      [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
        "  <url><loc>https://kiranabar.pk/</loc></url>",
        "  <url><loc>https://kiranabar.pk/products/gold-bangle</loc><lastmod>2026-12-10T08:30:00.000Z</lastmod></url>",
        "</urlset>",
        "",
      ].join("\n"),
    );
  });

  it("escapes characters XML can't hold as they are", () => {
    expect(sitemapXml([{ loc: "https://kiranabar.pk/products?collection=a&b=<c>" }])).toContain(
      "<loc>https://kiranabar.pk/products?collection=a&amp;b=&lt;c&gt;</loc>",
    );
  });
});

describe("robotsTxt", () => {
  it("keeps shoppers' private pages out of search, and points to the sitemap", () => {
    expect(robotsTxt("https://kiranabar.pk")).toBe(
      [
        "User-agent: *",
        "Disallow: /cart",
        "Disallow: /checkout",
        "Disallow: /account",
        "Disallow: /orders",
        "Disallow: /wishlist",
        "Disallow: /forgot-password",
        "Disallow: /reset-password",
        "",
        "Sitemap: https://kiranabar.pk/sitemap.xml",
        "",
      ].join("\n"),
    );
  });

  it("doesn't double the slash when the site address ends with one", () => {
    expect(robotsTxt("https://kiranabar.pk/")).toContain(
      "Sitemap: https://kiranabar.pk/sitemap.xml",
    );
  });
});
