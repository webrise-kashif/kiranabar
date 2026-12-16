/** Tells crawlers what to leave alone (shoppers' private pages) and where the sitemap is. */
export default defineEventHandler((event) => {
  const { siteUrl } = useRuntimeConfig(event).public;
  setHeader(event, "content-type", "text/plain; charset=utf-8");
  return robotsTxt(siteUrl);
});
