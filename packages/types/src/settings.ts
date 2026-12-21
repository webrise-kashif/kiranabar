/** Store-wide delivery and payment settings (`GET /settings/checkout`). Amounts are in the store currency. */
export interface CheckoutSettings {
  shippingFee: string;
  /** Orders with a subtotal at least this ship free; null means never. */
  freeShippingThreshold: string | null;
  /** Cash on delivery isn't offered above this order total; null means no limit. */
  cashOnDeliveryLimit: string | null;
  /** Orders from numbers with a clean record (delivered before, never refused or cancelled) are confirmed without a call. */
  autoConfirmTrusted: boolean;
  /** Staff are warned when an on-sale item's stock falls to this or below. */
  lowStockThreshold: number;
}

/** A customer email whose wording staff can change. */
export type EmailKind =
  | "ORDER_PLACED"
  | "ORDER_CONFIRMED"
  | "ORDER_SHIPPED"
  | "ORDER_DELIVERED"
  | "ORDER_CANCELLED"
  | "REVIEW_REMINDER"
  | "REFUND_SENT";

/** The parts of an email staff can write; `{order}` and `{name}` are filled in when it's sent. */
export interface EmailWording {
  subject: string;
  heading: string;
  message: string;
}

/** One email's current wording (`GET /settings/emails`), and whether it's still the default. */
export interface EmailWordingSetting extends EmailWording {
  kind: EmailKind;
  isDefault: boolean;
}

/** How an email attempt went: sent, failed, or not sent because email is switched off. */
/** SAVED: written to a file instead of sent (EMAIL_PROVIDER=log, development). */
export type EmailStatus = "SENT" | "SAVED" | "FAILED" | "NOT_SENT";

/** One email the store tried to send (`GET /emails`, staff only). */
export interface EmailLogEntry {
  id: string;
  to: string;
  subject: string;
  /** e.g. "ORDER_PLACED", "NEW_ORDER_TO_STORE", "LOW_STOCK"; null if untagged. */
  kind: string | null;
  orderId: string | null;
  status: EmailStatus;
  /** Why it failed. */
  error: string | null;
  createdAt: string;
}

/** One email in full, to preview (`GET /emails/:id`). A guest's private order link is hidden. */
export interface EmailLogDetail extends EmailLogEntry {
  html: string;
  text: string;
}

/** How shoppers reach the store (`GET /settings/contact`); numbers as +92XXXXXXXXXX. */
export interface StoreContact {
  phone: string;
  whatsapp: string;
  email: string;
  location: string;
  hours: string;
}
