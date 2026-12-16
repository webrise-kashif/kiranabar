import type { AdminReview } from "@kiranabar/types";
import type { ModerateReviewInput } from "@kiranabar/validation";
import { apiClient } from "../lib/api-client";

/** Hide or show a review, or set or clear (null) the store's public reply. */
export function moderateReview(id: string, input: ModerateReviewInput): Promise<AdminReview> {
  return apiClient.patch<AdminReview>(`/reviews/${id}`, input);
}

export async function deleteReview(id: string): Promise<void> {
  await apiClient.delete(`/reviews/${id}`);
}
