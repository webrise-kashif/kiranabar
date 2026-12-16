import type { Product, ProductImage } from "@kiranabar/types";
import { describeProduct, plainText, SITE_DESCRIPTION, SITE_NAME } from "../../app/utils/seo";
import { describeVariant } from "../../app/utils/variant";
import { escapeXml } from "./sitemap";

/** Google takes up to 10 extra photos per item. */
const MAX_EXTRA_IMAGES = 10;

/** Main photo first, then display order. */
function ordered(images: ProductImage[]): string[] {
  return [...images]
    .sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary) || a.position - b.position)
    .map((image) => image.url);
}

interface FeedItem {
  id: string;
  groupId?: string;
  title: string;
  attributes: Record<string, string>;
  price: string;
  salePrice: string | null;
  inStock: boolean;
  images: string[];
}

/** A product as Google items: one, or one per variant on sale (grouped under the product). */
function feedItems(product: Product): FeedItem[] {
  const general = ordered(product.images.filter((image) => image.variantId === null));
  const variants = product.variants.filter((variant) => variant.status === "ACTIVE");
  if (variants.length === 0) {
    return [
      {
        id: product.sku,
        title: product.name,
        attributes: {},
        price: product.price,
        salePrice: product.salePrice,
        inStock: (product.inventory?.quantityAvailable ?? 0) > 0,
        images: general,
      },
    ];
  }
  return variants.map((variant) => ({
    id: variant.sku,
    groupId: product.sku,
    title: `${product.name} (${describeVariant(variant.attributes)})`,
    attributes: variant.attributes,
    price: variant.price,
    salePrice: variant.salePrice,
    inStock: (variant.inventory?.quantityAvailable ?? 0) > 0,
    images: [...ordered(variant.images), ...general],
  }));
}

/**
 * The store's products as a Google Merchant Center feed (RSS 2.0 with
 * Google's product fields), for free listings and Shopping. Products without
 * a photo are left out -- Google rejects items without an image. The
 * products aren't sold under a maker's brand or barcode, so the brand is the
 * store and identifier_exists is "no".
 */
export function merchantFeedXml(
  products: Product[],
  store: { siteUrl: string; shippingFee: string | null },
): string {
  const site = store.siteUrl.replace(/\/+$/, "");
  const tag = (name: string, value: string) => `<${name}>${escapeXml(value)}</${name}>`;

  const entries = products.flatMap((product) => {
    const description = plainText(product.description ?? "") || describeProduct(product);
    return feedItems(product)
      .filter((item) => item.images.length > 0)
      .map((item) => {
        const [image, ...extra] = item.images;
        const lines = [
          tag("g:id", item.id),
          ...(item.groupId ? [tag("g:item_group_id", item.groupId)] : []),
          tag("title", item.title),
          tag("description", description),
          tag("link", `${site}/products/${product.slug}`),
          tag("g:image_link", image!),
          ...extra.slice(0, MAX_EXTRA_IMAGES).map((url) => tag("g:additional_image_link", url)),
          tag("g:availability", item.inStock ? "in_stock" : "out_of_stock"),
          tag("g:price", `${item.price} ${product.currency}`),
          ...(item.salePrice ? [tag("g:sale_price", `${item.salePrice} ${product.currency}`)] : []),
          tag("g:condition", "new"),
          tag("g:brand", SITE_NAME),
          tag("g:identifier_exists", "no"),
          ...(item.attributes.color ? [tag("g:color", item.attributes.color)] : []),
          ...(item.attributes.size ? [tag("g:size", item.attributes.size)] : []),
          ...(product.collection ? [tag("g:product_type", product.collection.name)] : []),
          ...(store.shippingFee !== null
            ? [
                `<g:shipping>${tag("g:country", "PK")}${tag("g:price", `${store.shippingFee} ${product.currency}`)}</g:shipping>`,
              ]
            : []),
        ];
        return `    <item>\n      ${lines.join("\n      ")}\n    </item>`;
      });
  });

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">',
    "  <channel>",
    `    ${tag("title", SITE_NAME)}`,
    `    ${tag("link", site)}`,
    `    ${tag("description", SITE_DESCRIPTION)}`,
    ...entries,
    "  </channel>",
    "</rss>",
    "",
  ].join("\n");
}
