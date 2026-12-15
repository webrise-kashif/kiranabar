/**
 * Formats a decimal-string amount from the API (e.g. "24.99") for display:
 * "Rs 1,500" / "Rs 24.99" for rupees, "$24.90" for dollars. Converting to a
 * number here is safe: it's display only -- all money arithmetic happens
 * server-side on Decimals.
 */
export function formatMoney(amount: string, currency: string): string {
  const value = Number(amount);
  const locale = currency === "PKR" ? "en-PK" : "en-US";
  // Intl shows rupees without decimals by default, which would round
  // Rs 24.99 to "Rs 25" -- a price other than the one charged. Whole amounts
  // keep the currency's usual digits; any fraction always shows two.
  const usualDigits =
    new Intl.NumberFormat(locale, { style: "currency", currency }).resolvedOptions()
      .minimumFractionDigits ?? 2;
  const minimumFractionDigits = Number.isInteger(value) ? usualDigits : 2;
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    minimumFractionDigits,
    maximumFractionDigits: 2,
  }).format(value);
}
