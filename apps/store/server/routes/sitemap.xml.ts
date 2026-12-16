import type { Collection, Product } from "@kiranabar/types";

/** The store's written pages: help, policies and about. */
const INFO_PAGES = [
  "/track-order",
  "/contact",
  "/faq",
  "/about",
  "/policies/shipping",
  "/policies/returns",
  "/policies/privacy",
  "/policies/terms",
];

/**
 * Every page worth finding in search: the home page, the catalog, the help
 * and policy pages, each collection, and each product on sale (the API only lists ACTIVE products to the public). Built
 * from the API on each request, so it's never out of date.
 */
export default defineEventHandler(async (event) => {
  const { siteUrl, apiBaseUrl } = useRuntimeConfig(event).public;
  const at = (path: string) => `${siteUrl.replace(/\/+$/, "")}${path}`;

  const [products, collections] = await Promise.all([
    fetchAll<Product>(apiBaseUrl, "/products"),
    fetchAll<Collection>(apiBaseUrl, "/collections"),
  ]);

  setHeader(event, "content-type", "application/xml; charset=utf-8");
  // Crawlers needn't fetch it more than hourly.
  setHeader(event, "cache-control", "public, max-age=3600");
  return sitemapXml([
    { loc: at("/") },
    { loc: at("/products") },
    { loc: at("/collections") },
    ...INFO_PAGES.map((path) => ({ loc: at(path) })),
    ...collections.map((collection) => ({
      loc: at(`/collections/${collection.slug}`),
      lastmod: collection.updatedAt,
    })),
    ...products.map((product) => ({
      loc: at(`/products/${product.slug}`),
      lastmod: product.updatedAt,
    })),
  ]);
});
