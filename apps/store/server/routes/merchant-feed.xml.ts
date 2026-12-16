import type { CheckoutSettings, Product } from "@kiranabar/types";

/**
 * The Google Merchant Center product feed: every product on sale (the API
 * only lists ACTIVE ones to the public), with the store's current delivery
 * fee. Built from the API on each request, so it's never out of date --
 * add this address in Merchant Center as a scheduled fetch.
 */
export default defineEventHandler(async (event) => {
  const { siteUrl, apiBaseUrl } = useRuntimeConfig(event).public;

  const [products, settings] = await Promise.all([
    fetchAll<Product>(apiBaseUrl, "/products"),
    // Without the fee, items just leave delivery out.
    $fetch<{ data: CheckoutSettings }>(`${apiBaseUrl}/settings/checkout`).then(
      ({ data }) => data,
      () => null,
    ),
  ]);

  setHeader(event, "content-type", "application/xml; charset=utf-8");
  setHeader(event, "cache-control", "public, max-age=3600");
  return merchantFeedXml(products, { siteUrl, shippingFee: settings?.shippingFee ?? null });
});
