import { z } from "zod";
import { decimalStringSchema } from "./product";

/** How a refund is paid back: orders are cash on delivery, so never in cash. */
export const REFUND_METHODS = ["BANK_TRANSFER", "JAZZCASH", "EASYPAISA"] as const;
export const refundMethodSchema = z.enum(REFUND_METHODS);

/**
 * A refund staff have paid on a delivered order. `items` are the order's
 * lines that came back, put back into stock; a refund can have none (e.g.
 * a goodwill refund). The amount is checked against what's left to refund
 * by the API.
 */
export const refundSchema = z.object({
  amount: decimalStringSchema.refine((value) => Number(value) > 0, "Enter an amount above zero"),
  method: refundMethodSchema,
  /** The bank or wallet transaction ID, if there is one. */
  reference: z
    .string()
    .trim()
    .max(100, "Keep it to 100 characters or fewer")
    .nullish()
    .transform((value) => value || null),
  items: z
    .array(
      z.object({
        orderItemId: z.string().uuid(),
        quantity: z.number().int().min(1, "At least 1"),
      }),
    )
    .default([])
    .refine(
      (items) => new Set(items.map((item) => item.orderItemId)).size === items.length,
      "List each item once",
    ),
});
export type RefundInput = z.infer<typeof refundSchema>;
