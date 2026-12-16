import { z } from "zod";
import { decimalStringSchema } from "./product";

/** A money amount that can be switched off: blank or null means "none". */
const optionalAmount = z
  .union([z.literal(""), z.null(), decimalStringSchema])
  .transform((value) => value || null);

/** Store-wide delivery and payment settings, edited by staff. Amounts are in the store currency. */
export const checkoutSettingsSchema = z.object({
  /** Charged on every order below the free-delivery threshold. "0" for free delivery always. */
  shippingFee: decimalStringSchema,
  /** Orders whose subtotal is at least this ship free; null means never. */
  freeShippingThreshold: optionalAmount,
  /** Cash on delivery is refused for orders whose total is above this; null means no limit. */
  cashOnDeliveryLimit: optionalAmount.refine(
    (value) => value === null || Number(value) > 0,
    "Set a limit above zero, or leave it blank",
  ),
});
export type CheckoutSettingsInput = z.infer<typeof checkoutSettingsSchema>;
