import type { PaginatedResult } from "./pagination";

export type ReviewStatus = "VISIBLE" | "HIDDEN";

/**
 * A product review as shoppers see it. Only customers who received the
 * product can write one, so every review is from a verified buyer.
 */
export interface Review {
  id: string;
  productId: string;
  /** Whole stars, 1 to 5. */
  rating: number;
  title: string | null;
  body: string | null;
  /** The name the buyer chose to show (e.g. "Jane D."), never their email. */
  authorName: string;
  /** The store's public answer, if staff wrote one. */
  reply: string | null;
  repliedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

/** Ratings across a product's visible reviews. */
export interface ReviewSummary {
  /** Mean stars, to one decimal place; null with no reviews. */
  average: number | null;
  count: number;
  /** How many reviews gave each number of stars. */
  breakdown: Record<1 | 2 | 3 | 4 | 5, number>;
}

/** `GET /products/:idOrSlug/reviews`: a page of visible reviews, plus the summary. */
export interface ProductReviews extends PaginatedResult<Review> {
  summary: ReviewSummary;
}

/** `GET /products/:idOrSlug/reviews/mine`: whether the caller may review it, and their review. */
export interface MyReview {
  /** True once the caller has an order containing the product that was delivered. */
  canReview: boolean;
  /** Their review, hidden by staff or not. */
  review: (Review & { status: ReviewStatus }) | null;
  /** A name to start the form with, e.g. "Jane D." from their delivery details. */
  suggestedName: string | null;
}

/** A review as staff see it in the admin portal. */
export interface AdminReview extends Review {
  status: ReviewStatus;
  product: { id: string; name: string; slug: string };
  /** The reviewer's account email, for staff only. */
  userEmail: string;
}

/** Stars on a product card or page: the average and count of visible reviews. */
export interface ProductRating {
  /** Mean stars, to one decimal place; null with no reviews. */
  average: number | null;
  count: number;
}
