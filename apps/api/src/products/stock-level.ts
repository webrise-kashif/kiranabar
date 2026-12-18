import type { ProductStock } from "@kiranabar/types";

/**
 * How much of a product is on sale, against the staff's low-stock level --
 * the store's own stock rule: a product with on-sale variants sells from
 * them (its own count is unused), and is LOW if any of them is at the level
 * or below, OUT if all have sold out. Without on-sale variants, its own
 * stock decides.
 */
export function stockSummary(
  product: {
    inventory: { quantityAvailable: number } | null;
    variants: { status: string; inventory: { quantityAvailable: number } | null }[];
  },
  threshold: number,
): ProductStock {
  const onSale = product.variants.filter((variant) => variant.status === "ACTIVE");
  const counts =
    onSale.length > 0
      ? onSale.map((variant) => variant.inventory?.quantityAvailable ?? 0)
      : [product.inventory?.quantityAvailable ?? 0];

  const available = counts.reduce((sum, count) => sum + count, 0);
  const level = available === 0 ? "OUT" : counts.some((count) => count <= threshold) ? "LOW" : "OK";
  return { available, level };
}
