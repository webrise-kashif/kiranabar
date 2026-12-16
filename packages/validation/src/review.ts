import { z } from "zod";
import { paginationQuerySchema } from "./pagination";

export const reviewStatusSchema = z.enum(["VISIBLE", "HIDDEN"]);

/** Optional free text: trimmed, and left out when blank. */
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((value) => (value === "" ? undefined : value))
    .optional();

/**
 * A buyer's review of a product, as written (or rewritten) in full -- the
 * API replaces their previous review with it, so an omitted title or text
 * clears it.
 */
export const writeReviewSchema = z.object({
  rating: z.number().int().min(1).max(5),
  authorName: z.string().trim().min(1, "Add the name to show with your review").max(40),
  title: optionalText(120),
  body: optionalText(2000),
});
export type WriteReviewInput = z.infer<typeof writeReviewSchema>;

/** A product's public reviews, a page at a time. */
export const reviewQuerySchema = paginationQuerySchema.extend({
  pageSize: z.coerce.number().int().min(1).max(50).default(10),
  sort: z.enum(["newest", "highest", "lowest"]).default("newest"),
});
export type ReviewQuery = z.infer<typeof reviewQuerySchema>;

/** Every review, for staff: filter by status, star rating, or product. */
export const adminReviewQuerySchema = paginationQuerySchema.extend({
  status: reviewStatusSchema.optional(),
  rating: z.coerce.number().int().min(1).max(5).optional(),
  productId: z.uuid().optional(),
});
export type AdminReviewQuery = z.infer<typeof adminReviewQuerySchema>;

/** Staff moderation: hide/show a review, and set or clear (null) the store's reply. */
export const moderateReviewSchema = z
  .object({
    status: reviewStatusSchema.optional(),
    reply: z
      .string()
      .trim()
      .max(1000)
      .transform((value) => (value === "" ? null : value))
      .nullable()
      .optional(),
  })
  .refine((input) => input.status !== undefined || input.reply !== undefined, {
    message: "Nothing to change",
  });
export type ModerateReviewInput = z.infer<typeof moderateReviewSchema>;
