import type { ProductRating } from "@kiranabar/types";
import type { PrismaService } from "../prisma/prisma.service";

/** A product nobody has (visibly) reviewed. */
export const NO_RATING: ProductRating = { average: null, count: 0 };

/** Mean stars to one decimal place, as shoppers see it ("4.7"). */
export function roundAverage(average: number): number {
  return Math.round(average * 10) / 10;
}

/**
 * The rating each product shows on its card and page: the average and count
 * of its VISIBLE reviews (hidden ones never count). One query for any
 * number of products; products without reviews get NO_RATING.
 */
export async function ratingsByProduct(
  prisma: PrismaService,
  productIds: string[],
): Promise<Map<string, ProductRating>> {
  const ratings = new Map(productIds.map((id) => [id, NO_RATING]));
  if (productIds.length === 0) return ratings;

  const groups = await prisma.review.groupBy({
    by: ["productId"],
    where: { productId: { in: productIds }, status: "VISIBLE" },
    _avg: { rating: true },
    _count: { _all: true },
  });
  for (const group of groups) {
    ratings.set(group.productId, {
      average: group._avg.rating === null ? null : roundAverage(group._avg.rating),
      count: group._count._all,
    });
  }
  return ratings;
}
