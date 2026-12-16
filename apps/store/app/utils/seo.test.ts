import type { Product, ProductVariant } from "@kiranabar/types";
import { describe, expect, it } from "vitest";
import { breadcrumbJsonLd, describeCollection, describeProduct, productJsonLd } from "./seo";

function product(overrides: Partial<Product> = {}): Product {
  return {
    id: "p1",
    name: "Kundan Jhumka Earrings",
    slug: "kundan-jhumka-earrings",
    description: "Hand-set kundan jhumkas with pearl drops.",
    sku: "JHUMKA-001",
    price: "2500.00",
    salePrice: "1850.00",
    currency: "PKR",
    status: "ACTIVE",
    collectionId: null,
    collection: null,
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

const URL = "https://kiranabar.pk/products/kundan-jhumka-earrings";

describe("describeProduct", () => {
  it("uses the product's own description, on one line", () => {
    expect(
      describeProduct(product({ description: "Hand-set kundan.\n\nWith  pearl drops." })),
    ).toBe("Hand-set kundan. With pearl drops.");
  });

  it("shortens a long description at a word, to fit a search result", () => {
    const long = `${"Beautiful handmade earrings ".repeat(10)}end`;

    const description = describeProduct(product({ description: long }));

    expect(description.length).toBeLessThanOrEqual(160);
    expect(description.endsWith("…")).toBe(true);
    expect(description).not.toMatch(/\s…$/);
    expect(long.startsWith(description.slice(0, -1))).toBe(true);
  });

  it("writes one when the product has none", () => {
    expect(describeProduct(product({ description: "  " }))).toBe(
      "Buy Kundan Jhumka Earrings online at Kiranabar. Cash on delivery across Pakistan.",
    );
  });
});

describe("productJsonLd", () => {
  it("describes the product, its photos (main one first) and its price for Google", () => {
    expect(productJsonLd(product(), URL)).toEqual({
      "@context": "https://schema.org",
      "@type": "Product",
      name: "Kundan Jhumka Earrings",
      description: "Hand-set kundan jhumkas with pearl drops.",
      sku: "JHUMKA-001",
      url: URL,
      image: ["https://cdn.example.com/front.jpg", "https://cdn.example.com/side.jpg"],
      brand: { "@type": "Brand", name: "Kiranabar" },
      offers: {
        "@type": "Offer",
        url: URL,
        price: "1850.00",
        priceCurrency: "PKR",
        availability: "https://schema.org/InStock",
        itemCondition: "https://schema.org/NewCondition",
      },
    });
  });

  it("says when the product is out of stock", () => {
    const ld = productJsonLd(
      product({ inventory: { quantityAvailable: 0, quantityReserved: 0, version: 1 } }),
      URL,
    );

    expect(ld.offers).toMatchObject({ availability: "https://schema.org/OutOfStock" });
  });

  it("gives a price range across the variants on sale, in stock if any is", () => {
    const ld = productJsonLd(
      product({
        variants: [
          variant({
            id: "v1",
            price: "2500.00",
            salePrice: "2200.00",
            inventory: { quantityAvailable: 0, quantityReserved: 0, version: 0 },
          }),
          variant({ id: "v2", price: "3100.00" }),
          variant({ id: "v3", price: "900.00", status: "ARCHIVED" }),
        ],
      }),
      URL,
    );

    expect(ld.offers).toEqual({
      "@type": "AggregateOffer",
      url: URL,
      lowPrice: "2200.00",
      highPrice: "3100.00",
      offerCount: 2,
      priceCurrency: "PKR",
      availability: "https://schema.org/InStock",
      itemCondition: "https://schema.org/NewCondition",
    });
  });

  it("adds the star rating from reviews, once there are some", () => {
    expect(productJsonLd(product(), URL).aggregateRating).toBeUndefined();

    const rated = productJsonLd(product({ rating: { average: 4.5, count: 12 } }), URL);

    expect(rated.aggregateRating).toEqual({
      "@type": "AggregateRating",
      ratingValue: 4.5,
      reviewCount: 12,
      bestRating: 5,
      worstRating: 1,
    });
  });
});

describe("describeCollection", () => {
  it("uses the collection's own description, or writes one", () => {
    expect(describeCollection({ name: "Kitchen", description: "Pots,\n pans and more." })).toBe(
      "Pots, pans and more.",
    );
    expect(describeCollection({ name: "Kitchen", description: null })).toBe(
      "Shop Kitchen online at Kiranabar. Cash on delivery across Pakistan.",
    );
  });
});

describe("breadcrumbJsonLd", () => {
  it("lists the trail for Google, in order", () => {
    expect(
      breadcrumbJsonLd([
        { name: "Home", url: "https://kiranabar.pk/" },
        { name: "Collections", url: "https://kiranabar.pk/collections" },
        { name: "Kitchen", url: "https://kiranabar.pk/collections/kitchen" },
      ]),
    ).toEqual({
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: "https://kiranabar.pk/" },
        {
          "@type": "ListItem",
          position: 2,
          name: "Collections",
          item: "https://kiranabar.pk/collections",
        },
        {
          "@type": "ListItem",
          position: 3,
          name: "Kitchen",
          item: "https://kiranabar.pk/collections/kitchen",
        },
      ],
    });
  });
});
