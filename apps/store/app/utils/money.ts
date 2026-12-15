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

/** "1619.10" → 161910 paisa (or cents): whole numbers, so subtracting is exact. */
function toMinorUnits(amount: string): number {
  const [whole = "0", fraction = ""] = amount.split(".");
  return Number(whole) * 100 + Number(fraction.padEnd(2, "0").slice(0, 2));
}

/**
 * What a sale price saves off the regular price, e.g. "3999.00" → "1619.10"
 * saves { amount: "2379.90", percentOff: 59 }; null when nothing is saved.
 * The percent rounds down, so it never claims more off than the real discount.
 */
export function saving(
  price: string,
  salePrice: string | null,
): { amount: string; percentOff: number } | null {
  if (salePrice === null) return null;
  const regular = toMinorUnits(price);
  const saved = regular - toMinorUnits(salePrice);
  if (saved <= 0) return null;
  return {
    amount: `${Math.floor(saved / 100)}.${String(saved % 100).padStart(2, "0")}`,
    percentOff: Math.floor((saved * 100) / regular),
  };
}
