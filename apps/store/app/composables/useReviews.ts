import type { MyReview, ProductReviews, Review } from "@kiranabar/types";
import type { WriteReviewInput } from "@kiranabar/validation";

export type ReviewSort = "newest" | "highest" | "lowest";

/**
 * A product's reviews: anyone can read them; a signed-in buyer writes,
 * rewrites, or deletes their own (the API decides who has bought it).
 */
export function useReviews() {
  const apiClient = useApiClient();
  const base = (product: string) => `/products/${encodeURIComponent(product)}/reviews`;

  return {
    fetchReviews: (product: string, query: { page: number; sort: ReviewSort }) =>
      apiClient.get<ProductReviews>(base(product), { query }),
    fetchMyReview: (product: string) => apiClient.get<MyReview>(`${base(product)}/mine`),
    writeMyReview: (product: string, input: WriteReviewInput) =>
      apiClient.put<Review>(`${base(product)}/mine`, input),
    deleteMyReview: (product: string) => apiClient.delete(`${base(product)}/mine`),
  };
}
