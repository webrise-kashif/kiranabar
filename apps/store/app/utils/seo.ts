import type { Product, StoreContact } from "@kiranabar/types";
import { RETURN_DAYS } from "./store-info";
import { richTextToPlain } from "./rich-text";

export const SITE_NAME = "Kiranabar";

/** Shown in link previews for pages without a photo of their own (public/og-image.png, 1200×630). */
export const DEFAULT_SHARE_IMAGE = { path: "/og-image.png" } as const;

/** The home page's description, and the fallback for pages without their own. */
export const SITE_DESCRIPTION =
  "Shop online at Kiranabar — everything you need, all in one place. Cash on delivery across Pakistan.";

/**
 * Text for search results and feeds: on one line, without the formatting
 * marks descriptions are typed with (**bold**, "- " lists, "# " headings --
 * see utils/rich-text) -- Google would show them as they are.
 */
export function plainText(text: string): string {
  return richTextToPlain(text);
}

/** Search results show about 155–160 characters of a description. */
const MAX_DESCRIPTION = 160;

/**
 * A product's search-result description: its own text on one line, cut at a
 * word to fit, or a sentence about it when it has none.
 */
export function describeProduct(product: Product): string {
  const text = plainText(product.description ?? "");
  if (!text) {
    return `Buy ${product.name} online at ${SITE_NAME}. Cash on delivery across Pakistan.`;
  }
  return fitDescription(text);
}

/** Cuts text at a word to fit a search result, marking the cut with "…". */
function fitDescription(text: string): string {
  if (text.length <= MAX_DESCRIPTION) return text;
  const cut = text.slice(0, MAX_DESCRIPTION - 1);
  const atWord = cut.slice(0, cut.lastIndexOf(" ")).trimEnd();
  return `${atWord || cut}…`;
}

const IN_STOCK = "https://schema.org/InStock";
const OUT_OF_STOCK = "https://schema.org/OutOfStock";
const NEW_CONDITION = "https://schema.org/NewCondition";

/** Photos for the product as a whole (not one variant's), main one first. */
function productImages(product: Product): string[] {
  return product.images
    .filter((image) => image.variantId === null)
    .sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary) || a.position - b.position)
    .map((image) => image.url);
}

/**
 * schema.org Product data for Google: price (a range across the variants on
 * sale, when there are any), stock, and the star rating from reviews.
 * Prices are compared as numbers only to pick the lowest and highest -- the
 * amounts themselves are passed on exactly as the API sent them.
 */
/** Delivery within Pakistan: sent within a day, arriving in 3–5 working days. */
function shippingDetails(fee: string, currency: string) {
  return {
    "@type": "OfferShippingDetails",
    shippingRate: { "@type": "MonetaryAmount", value: fee, currency },
    shippingDestination: { "@type": "DefinedRegion", addressCountry: "PK" },
    deliveryTime: {
      "@type": "ShippingDeliveryTime",
      handlingTime: { "@type": "QuantitativeValue", minValue: 0, maxValue: 1, unitCode: "DAY" },
      transitTime: { "@type": "QuantitativeValue", minValue: 3, maxValue: 5, unitCode: "DAY" },
    },
  };
}

/** The returns policy: within RETURN_DAYS, by courier, the customer paying the return delivery. */
const RETURN_POLICY = {
  "@type": "MerchantReturnPolicy",
  applicableCountry: "PK",
  returnPolicyCategory: "https://schema.org/MerchantReturnFiniteReturnWindow",
  merchantReturnDays: RETURN_DAYS,
  returnMethod: "https://schema.org/ReturnByMail",
  returnFees: "https://schema.org/ReturnShippingFees",
};

/**
 * `store.shippingFee` is the store's current delivery fee (checkout
 * settings), so Google can show delivery costs; null leaves delivery out
 * (e.g. the settings couldn't be loaded) -- the returns policy is always there.
 */
export function productJsonLd(
  product: Product,
  url: string,
  store: { shippingFee: string | null } = { shippingFee: null },
): Record<string, unknown> {
  const variants = product.variants.filter((variant) => variant.status === "ACTIVE");
  const priceOf = (item: { price: string; salePrice: string | null }) =>
    item.salePrice ?? item.price;

  let offers: Record<string, unknown>;
  if (variants.length > 0) {
    const prices = variants.map(priceOf).sort((a, b) => Number(a) - Number(b));
    const inStock = variants.some((variant) => (variant.inventory?.quantityAvailable ?? 0) > 0);
    offers = {
      "@type": "AggregateOffer",
      url,
      lowPrice: prices[0],
      highPrice: prices[prices.length - 1],
      offerCount: variants.length,
      priceCurrency: product.currency,
      availability: inStock ? IN_STOCK : OUT_OF_STOCK,
      itemCondition: NEW_CONDITION,
    };
  } else {
    offers = {
      "@type": "Offer",
      url,
      price: priceOf(product),
      priceCurrency: product.currency,
      availability: (product.inventory?.quantityAvailable ?? 0) > 0 ? IN_STOCK : OUT_OF_STOCK,
      itemCondition: NEW_CONDITION,
    };
  }

  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    description: describeProduct(product),
    sku: product.sku,
    url,
    image: productImages(product),
    brand: { "@type": "Brand", name: SITE_NAME },
    offers: {
      ...offers,
      ...(store.shippingFee !== null
        ? { shippingDetails: shippingDetails(store.shippingFee, product.currency) }
        : {}),
      hasMerchantReturnPolicy: RETURN_POLICY,
    },
    ...(product.rating.count > 0 && product.rating.average !== null
      ? {
          aggregateRating: {
            "@type": "AggregateRating",
            ratingValue: product.rating.average,
            reviewCount: product.rating.count,
            bestRating: 5,
            worstRating: 1,
          },
        }
      : {}),
  };
}

/** `path` on the site's public address, e.g. "https://kiranabar.pk/products/x". */
export function siteUrl(base: string, path: string): string {
  return `${base.replace(/\/+$/, "")}${path}`;
}

/** A collection's search-result description: its own text, or a sentence about it. */
export function describeCollection(collection: {
  name: string;
  description: string | null;
}): string {
  const text = plainText(collection.description ?? "");
  return text
    ? fitDescription(text)
    : `Shop ${collection.name} online at ${SITE_NAME}. Cash on delivery across Pakistan.`;
}

/** schema.org BreadcrumbList: the trail from the home page to this one, for Google. */
export function breadcrumbJsonLd(trail: { name: string; url: string }[]): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: trail.map((crumb, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: crumb.name,
      item: crumb.url,
    })),
  };
}

/** JSON-LD for a <script> tag: "<" escaped so text in it can never close the tag. */
export function jsonLdScript(data: Record<string, unknown>) {
  return {
    type: "application/ld+json" as const,
    innerHTML: JSON.stringify(data).replace(/</g, "\\u003c"),
  };
}

/** Home › the product's collection (or all products) › the product -- shown on its page and given to Google. */
export function productTrail(product: Product): { name: string; path: string }[] {
  return [
    { name: "Home", path: "/" },
    product.collection
      ? { name: product.collection.name, path: `/collections/${product.collection.slug}` }
      : { name: "Products", path: "/products" },
    { name: product.name, path: `/products/${product.slug}` },
  ];
}

/**
 * schema.org data about the store itself, for the home page: an online store,
 * its town and contact details (as saved in the admin), and its website. What Google can
 * use for the panel about a business.
 */
export function storeJsonLd(base: string, contact: StoreContact): Record<string, unknown> {
  const at = (path: string) => siteUrl(base, path);
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "OnlineStore",
        "@id": at("/#store"),
        name: SITE_NAME,
        url: at("/"),
        logo: at("/kiranabar.svg"),
        image: at(DEFAULT_SHARE_IMAGE.path),
        description: SITE_DESCRIPTION,
        email: contact.email,
        telephone: contact.phone,
        address: {
          "@type": "PostalAddress",
          // "Islamabad, Pakistan" -> "Islamabad"
          addressLocality: contact.location.split(",")[0]!.trim(),
          addressCountry: "PK",
        },
        contactPoint: {
          "@type": "ContactPoint",
          contactType: "customer service",
          telephone: contact.phone,
          email: contact.email,
          areaServed: "PK",
          availableLanguage: ["English", "Urdu"],
        },
      },
      {
        "@type": "WebSite",
        "@id": at("/#website"),
        name: SITE_NAME,
        url: at("/"),
        publisher: { "@id": at("/#store") },
      },
    ],
  };
}
