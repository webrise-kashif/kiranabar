import { z } from "zod";
import { paginationQuerySchema } from "./pagination";

/** The emails customers get, whose wording staff can change. (The new-order email to the store isn't one.) */
export const EMAIL_KINDS = [
  "ORDER_PLACED",
  "ORDER_CONFIRMED",
  "ORDER_SHIPPED",
  "ORDER_DELIVERED",
  "ORDER_CANCELLED",
  "REVIEW_REMINDER",
  "REFUND_SENT",
] as const;
export const emailKindSchema = z.enum(EMAIL_KINDS);
export type EmailKindInput = z.infer<typeof emailKindSchema>;

/** What staff can write into an email: filled in for each customer when it's sent. */
export const EMAIL_PLACEHOLDERS = ["order", "name"] as const;

const onlyKnownPlaceholders = (text: string) =>
  [...text.matchAll(/\{([^{}]*)\}/g)].every(([, name]) =>
    (EMAIL_PLACEHOLDERS as readonly string[]).includes(name!),
  );

function part(label: string, max: number, { oneLine }: { oneLine: boolean }) {
  let schema = z
    .string()
    .trim()
    .min(1, `Enter ${label}`)
    .max(max, `Keep it to ${max} characters or fewer`)
    .refine(onlyKnownPlaceholders, "Use only {order} and {name}");
  if (oneLine) {
    // A line break in a subject could be used to forge extra email headers.
    schema = schema.refine((text) => !/[\r\n]/.test(text), "Keep it to one line");
  }
  return schema;
}

/**
 * The wording of one customer email. The order's details, buttons and the
 * store's contact details are added around it automatically; a blank line
 * in the message starts a new paragraph.
 */
export const emailWordingSchema = z.object({
  subject: part("a subject", 150, { oneLine: true }),
  heading: part("a heading", 150, { oneLine: true }),
  message: part("a message", 2000, { oneLine: false }),
});
export type EmailWordingInput = z.infer<typeof emailWordingSchema>;

/** The staff's email log: a page at a time, optionally one result or one order's emails. */
export const emailLogQuerySchema = paginationQuerySchema.extend({
  status: z.enum(["SENT", "SAVED", "FAILED", "NOT_SENT"]).optional(),
  orderId: z.string().uuid().optional(),
});
export type EmailLogQuery = z.infer<typeof emailLogQuerySchema>;
