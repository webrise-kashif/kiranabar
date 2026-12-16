import type { Collection, PaginatedResult, Product } from "@kiranabar/types";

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

/** The API's largest page; the sitemap walks every page of products. */
const PAGE_SIZE = 100;

/**
 * Every page worth finding in search: the home page, the catalog, the help
 * and policy pages, each collection, and each product on sale (the API only lists ACTIVE products to the public). Built
 * from the API on each request, so it's never out of date.
 */
export default defineEventHandler(async (event) => {
  const { siteUrl, apiBaseUrl } = useRuntimeConfig(event).public;
  const at = (path: string) => `${siteUrl.replace(/\/+$/, "")}${path}`;

  /** Every item of a public list, walking its pages. */
  async function all<T>(path: string): Promise<T[]> {
    const items: T[] = [];
    for (let page = 1; ; page++) {
      const { data } = await $fetch<{ data: PaginatedResult<T> }>(`${apiBaseUrl}${path}`, {
        query: { page, pageSize: PAGE_SIZE },
      });
      items.push(...data.items);
      if (page * PAGE_SIZE >= data.total || data.items.length === 0) return items;
    }
  }

  const [products, collections] = await Promise.all([
    all<Product>("/products"),
    all<Collection>("/collections"),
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
