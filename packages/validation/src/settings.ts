import { z } from "zod";
import { emailSchema } from "./auth";
import { pakistanMobileSchema } from "./order";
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
  /**
   * Confirm an order straight away -- no confirmation call -- when its
   * mobile number has a clean record: at least one delivered order, and none
   * refused or cancelled. Required, so saving never switches it back on.
   */
  autoConfirmTrusted: z.boolean(),
  /**
   * Staff are warned (dashboard, product badges, an email) when an on-sale
   * item's stock falls to this or below. Required, like autoConfirmTrusted.
   */
  lowStockThreshold: z.coerce
    .number()
    .int("Use a whole number")
    .min(1, "Use 1 or more")
    .max(1000, "Use 1000 or less"),
});
export type CheckoutSettingsInput = z.infer<typeof checkoutSettingsSchema>;

const shortText = (missing: string) =>
  z.string().trim().min(1, missing).max(120, "Keep it to 120 characters or fewer");

/**
 * How shoppers reach the store, edited by staff: shown across the store
 * (footer, contact and policy pages) and in every email. Numbers are
 * stored as +92XXXXXXXXXX, however they're typed.
 */
export const storeContactSchema = z.object({
  phone: pakistanMobileSchema,
  /** For "WhatsApp us" links and the product page's enquiry button. */
  whatsapp: pakistanMobileSchema,
  email: emailSchema,
  location: shortText("Enter where the store is"),
  hours: shortText("Enter the opening hours"),
});
export type StoreContactInput = z.infer<typeof storeContactSchema>;
