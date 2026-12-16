import type { AdminReview, Review, ReviewStatus } from "@kiranabar/types";
import type { Review as PrismaReview } from "@prisma/client";

/** What shoppers see: no account details, no moderation status. */
export function toReview(review: PrismaReview): Review {
  return {
    id: review.id,
    productId: review.productId,
    rating: review.rating,
    title: review.title,
    body: review.body,
    authorName: review.authorName,
    reply: review.reply,
    repliedAt: review.repliedAt?.toISOString() ?? null,
    createdAt: review.createdAt.toISOString(),
    updatedAt: review.updatedAt.toISOString(),
  };
}

/** The author's own view: their review plus whether staff hid it. */
export function toOwnReview(review: PrismaReview): Review & { status: ReviewStatus } {
  return { ...toReview(review), status: review.status };
}

export const ADMIN_REVIEW_INCLUDE = {
  product: { select: { id: true, name: true, slug: true } },
  user: { select: { email: true } },
} as const;

type AdminReviewRow = PrismaReview & {
  product: { id: string; name: string; slug: string };
  user: { email: string };
};

export function toAdminReview(review: AdminReviewRow): AdminReview {
  return {
    ...toReview(review),
    status: review.status,
    product: review.product,
    userEmail: review.user.email,
  };
}
