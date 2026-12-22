import type { Product, ProductVariant } from "@kiranabar/types";
import { describe, expect, it } from "vitest";
import { merchantFeedXml } from "./merchant-feed";

function product(overrides: Partial<Product> = {}): Product {
  return {
    id: "p1",
    name: "Kundan Jhumka Earrings",
    slug: "kundan-jhumka-earrings",
    description: "Hand-set kundan jhumkas.\n\nWith pearl drops.",
    sku: "JHUMKA-001",
    price: "2500.00",
    salePrice: null,
    currency: "PKR",
    status: "ACTIVE",
    collectionId: "c1",
    collection: { id: "c1", name: "Earrings", slug: "earrings" },
    videoUrl: null,
    images: [
      {
        id: "i2",
        url: "https://cdn.example.com/side.jpg",
        altText: null,
        position: 1,
        isPrimary: false,
        variantId: null,
      },
      {
        id: "i1",
        url: "https://cdn.example.com/front.jpg",
        altText: null,
        position: 0,
        isPrimary: true,
        variantId: null,
      },
    ],
    inventory: { quantityAvailable: 4, quantityReserved: 0, version: 0 },
    variants: [],
    rating: { average: null, count: 0 },
    createdAt: "2026-12-01T00:00:00.000Z",
    updatedAt: "2026-12-10T00:00:00.000Z",
    ...overrides,
  };
}

function variant(overrides: Partial<ProductVariant>): ProductVariant {
  return {
    id: "v1",
    productId: "p1",
    sku: "JHUMKA-001-GOLD",
    price: "2500.00",
    salePrice: null,
    currency: "PKR",
    attributes: { color: "Gold" },
    status: "ACTIVE",
    images: [],
    inventory: { quantityAvailable: 2, quantityReserved: 0, version: 0 },
    createdAt: "2026-12-01T00:00:00.000Z",
    updatedAt: "2026-12-01T00:00:00.000Z",
    ...overrides,
  };
}

const SITE = { siteUrl: "https://kiranabar.pk", shippingFee: "300.00" };

/** The <item> blocks, in order. */
function items(xml: string): string[] {
  return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map((match) => match[1]!);
}

describe("merchantFeedXml", () => {
  it("is an RSS feed in Google's product format, about the store", () => {
    const xml = merchantFeedXml([], SITE);

    expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
    expect(xml).toContain('<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">');
    expect(xml).toContain("<title>Kiranabar</title>");
    expect(xml).toContain("<link>https://kiranabar.pk</link>");
  });

  it("lists a product with everything Google Shopping needs", () => {
    const [item] = items(merchantFeedXml([product()], SITE));

    for (const line of [
      "<g:id>JHUMKA-001</g:id>",
      "<title>Kundan Jhumka Earrings</title>",
      "<description>Hand-set kundan jhumkas. With pearl drops.</description>",
      "<link>https://kiranabar.pk/products/kundan-jhumka-earrings</link>",
      "<g:image_link>https://cdn.example.com/front.jpg</g:image_link>",
      "<g:additional_image_link>https://cdn.example.com/side.jpg</g:additional_image_link>",
      "<g:availability>in_stock</g:availability>",
      "<g:price>2500.00 PKR</g:price>",
      "<g:condition>new</g:condition>",
      "<g:brand>Kiranabar</g:brand>",
      "<g:identifier_exists>no</g:identifier_exists>",
      "<g:product_type>Earrings</g:product_type>",
      "<g:shipping><g:country>PK</g:country><g:price>300.00 PKR</g:price></g:shipping>",
    ]) {
      expect(item).toContain(line);
    }
    expect(item).not.toContain("<g:sale_price>");
  });

  it("gives the sale price, and says when something is out of stock", () => {
    const [item] = items(
      merchantFeedXml(
        [
          product({
            salePrice: "1850.00",
            inventory: { quantityAvailable: 0, quantityReserved: 0, version: 1 },
          }),
        ],
        SITE,
      ),
    );

    expect(item).toContain("<g:price>2500.00 PKR</g:price>");
    expect(item).toContain("<g:sale_price>1850.00 PKR</g:sale_price>");
    expect(item).toContain("<g:availability>out_of_stock</g:availability>");
  });

  it("gives the full description, without bold or italic markers", () => {
    const long = `${"Durable **stainless steel** build. ".repeat(10)}End.`;
    const [item] = items(merchantFeedXml([product({ description: long })], SITE));

    expect(item).toContain(
      `<description>${"Durable stainless steel build. ".repeat(10)}End.</description>`,
    );
  });

  it("leaves out a product without a photo -- Google rejects those", () => {
    expect(items(merchantFeedXml([product({ images: [] })], SITE))).toEqual([]);
  });

  it("lists each variant on sale as its own item, grouped under the product", () => {
    const feed = items(
      merchantFeedXml(
        [
          product({
            variants: [
              variant({
                id: "v1",
                sku: "JHUMKA-001-GOLD",
                attributes: { color: "Gold", size: "Small" },
                salePrice: "2200.00",
                images: [
                  {
                    id: "vi",
                    url: "https://cdn.example.com/gold.jpg",
                    altText: null,
                    position: 0,
                    isPrimary: true,
                    variantId: "v1",
                  },
                ],
              }),
              variant({
                id: "v2",
                sku: "JHUMKA-001-SILVER",
                attributes: { color: "Silver" },
                inventory: { quantityAvailable: 0, quantityReserved: 0, version: 0 },
              }),
              variant({ id: "v3", sku: "JHUMKA-001-OLD", status: "ARCHIVED" }),
            ],
          }),
        ],
        SITE,
      ),
    );

    expect(feed).toHaveLength(2);
    expect(feed[0]).toContain("<g:id>JHUMKA-001-GOLD</g:id>");
    expect(feed[0]).toContain("<g:item_group_id>JHUMKA-001</g:item_group_id>");
    expect(feed[0]).toContain("<title>Kundan Jhumka Earrings (Color: Gold · Size: Small)</title>");
    expect(feed[0]).toContain("<g:color>Gold</g:color>");
    expect(feed[0]).toContain("<g:size>Small</g:size>");
    expect(feed[0]).toContain("<g:sale_price>2200.00 PKR</g:sale_price>");
    // Its own photo first, then the product's.
    expect(feed[0]).toContain("<g:image_link>https://cdn.example.com/gold.jpg</g:image_link>");
    expect(feed[1]).toContain("<g:id>JHUMKA-001-SILVER</g:id>");
    expect(feed[1]).toContain("<g:availability>out_of_stock</g:availability>");
    expect(feed[1]).toContain("<g:image_link>https://cdn.example.com/front.jpg</g:image_link>");
  });

  it("leaves delivery out when the fee isn't known", () => {
    const [item] = items(merchantFeedXml([product()], { ...SITE, shippingFee: null }));

    expect(item).not.toContain("<g:shipping>");
  });

  it("escapes characters XML can't hold as they are", () => {
    const [item] = items(
      merchantFeedXml([product({ name: "Pots & Pans <set>", description: null })], SITE),
    );

    expect(item).toContain("<title>Pots &amp; Pans &lt;set&gt;</title>");
    // No description of its own: a sentence about it instead.
    expect(item).toContain(
      "<description>Buy Pots &amp; Pans &lt;set&gt; online at Kiranabar. Cash on delivery across Pakistan.</description>",
    );
  });
});
