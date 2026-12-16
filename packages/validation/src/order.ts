import { z } from "zod";
import { emailSchema } from "./auth";
import { paginationQuerySchema } from "./pagination";

/** The store delivers within Pakistan only (it also only sells in PKR). */
export const PAKISTAN_PROVINCES = [
  "Punjab",
  "Sindh",
  "Khyber Pakhtunkhwa",
  "Balochistan",
  "Islamabad Capital Territory",
  "Gilgit-Baltistan",
  "Azad Jammu and Kashmir",
] as const;

const MOBILE_MESSAGE = "Enter a Pakistani mobile number, e.g. 300 1234567";

/**
 * A Pakistani mobile number in any common spelling -- "300 1234567" (what a
 * shopper types after the store's fixed +92), "0300 1234567",
 * "+92 300 1234567", "0092-300-1234567" -- normalized to the international
 * "+923001234567", so couriers and SMS/WhatsApp can use it as is, and the
 * same customer's orders can be matched by it.
 */
export const pakistanMobileSchema = z
  .string()
  .trim()
  .transform((value) => value.replace(/[\s-]/g, "").replace(/^(\+92|0092|92|0)(?=3)/, ""))
  .refine((local) => /^3\d{9}$/.test(local), MOBILE_MESSAGE)
  .transform((local) => `+92${local}`);

/** Trimmed text; blank becomes undefined so an empty form field means "not given". */
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((value) => value || undefined);

export const shippingAddressSchema = z.object({
  recipientName: z
    .string()
    .trim()
    .min(1, "Enter the name of the person receiving the order")
    .max(200),
  phone: pakistanMobileSchema,
  line1: z.string().trim().min(1, "Enter the house, street and area").max(200),
  line2: optionalText(200),
  city: z.string().trim().min(1, "Enter the city").max(100),
  state: z.enum(PAKISTAN_PROVINCES, "Choose a province"),
  postalCode: optionalText(5).refine(
    (value) => value === undefined || /^\d{5}$/.test(value),
    "A postal code is 5 digits",
  ),
  country: z
    .string()
    .trim()
    .toUpperCase()
    .default("PK")
    .refine((country): boolean => country === "PK", "We only deliver within Pakistan"),
});
export type ShippingAddressInput = z.infer<typeof shippingAddressSchema>;

/**
 * Where the bill goes, when it isn't the delivery address: the same rules,
 * except the mobile number is optional (the delivery one is the contact) --
 * left blank, it's dropped.
 */
export const billingAddressSchema = shippingAddressSchema.extend({
  phone: z.preprocess(
    (value) => (typeof value === "string" && value.trim() === "" ? undefined : value),
    pakistanMobileSchema.optional(),
  ),
});
export type BillingAddressInput = z.infer<typeof billingAddressSchema>;

/** Only cash on delivery for now; wallets (JazzCash, Easypaisa) come later. */
export const paymentMethodSchema = z.enum(["CASH_ON_DELIVERY"]);

export const checkoutSchema = z.object({
  shippingAddress: shippingAddressSchema,
  /** Left out when billing goes to the delivery address. */
  billingAddress: billingAddressSchema.optional(),
  paymentMethod: paymentMethodSchema.default("CASH_ON_DELIVERY"),
  /**
   * Required for a guest (enforced by OrdersService, which knows whether the
   * caller is signed in); ignored for a signed-in customer, whose account
   * email is used instead.
   */
  email: emailSchema.optional(),
});
export type CheckoutInput = z.infer<typeof checkoutSchema>;

export const orderStatusSchema = z.enum([
  "PLACED",
  "CONFIRMED",
  "SHIPPED",
  "DELIVERED",
  "CANCELLED",
  "RETURNED",
]);

/**
 * `userId`, when present, is only honored for an ADMIN/SUPER_ADMIN caller
 * (view one customer's order history) -- a CUSTOMER's own id is always
 * forced server-side, the same "query param isn't trusted for
 * authorization" pattern as `productQuerySchema`'s `status`. `status` lets
 * staff list, say, every order still waiting to be confirmed.
 */
export const orderQuerySchema = paginationQuerySchema.extend({
  userId: z.string().uuid().optional(),
  status: orderStatusSchema.optional(),
});
export type OrderQuery = z.infer<typeof orderQuerySchema>;

/** `?token=` on a guest's order routes: the access token checkout returned. */
export const orderAccessQuerySchema = z.object({
  token: z.string().trim().min(1).max(200).optional(),
});
export type OrderAccessQuery = z.infer<typeof orderAccessQuerySchema>;

/**
 * Admin-only. `PLACED` is the automatic starting state, so it's never a
 * target; which moves are legal from which status is the API's call (see
 * OrdersService's ALLOWED_MOVES).
 */
export const updateOrderStatusSchema = z.object({
  status: orderStatusSchema.exclude(["PLACED"]),
});
export type UpdateOrderStatusInput = z.infer<typeof updateOrderStatusSchema>;

/**
 * "Track your order": the order number a shopper sees ("#1A2B3C4D" -- the
 * last 8 hex digits of the order's id) and the mobile number on the order.
 * Both must match, so an order number alone reveals nothing.
 */
export const trackOrderSchema = z.object({
  reference: z
    .string()
    .transform((value) => value.replace(/[\s#]/g, "").toLowerCase())
    .refine((value) => /^[0-9a-f]{8}$/.test(value), "Enter your order number, e.g. #1A2B3C4D"),
  phone: pakistanMobileSchema,
});
export type TrackOrderInput = z.infer<typeof trackOrderSchema>;
