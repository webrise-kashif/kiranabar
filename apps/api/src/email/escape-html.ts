/**
 * Makes text safe to put in HTML: customers' names and addresses go into
 * emails. Apostrophes are left alone ("We'll" stays readable) -- every
 * attribute in our emails is double-quoted, so they can't end one.
 */
export function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}
