/**
 * Where the parcel is. Payment is tracked separately (`PaymentStatus`),
 * because with cash on delivery an order ships before it's paid.
 *
 * PLACED -> CONFIRMED -> SHIPPED -> DELIVERED; PLACED/CONFIRMED -> CANCELLED;
 * SHIPPED -> RETURNED (refused at the door or sent back).
 */
export type OrderStatus =
  "PLACED" | "CONFIRMED" | "SHIPPED" | "DELIVERED" | "CANCELLED" | "RETURNED";

export type PaymentMethod = "CASH_ON_DELIVERY";

export type PaymentStatus = "UNPAID" | "PAID";

export interface ShippingAddress {
  recipientName: string;
  line1: string;
  line2: string | null;
  city: string;
  /** The province or territory. */
  state: string;
  postalCode: string | null;
  /** ISO 3166-1 alpha-2; always "PK" for new orders. */
  country: string;
  /** A mobile number like "+923001234567". null only on orders placed before it was required. */
  phone: string | null;
}

/** Where the bill goes when it isn't the delivery address -- the same fields; `phone` is optional (null when not given). */
export type BillingAddress = ShippingAddress;

/** A snapshot of a purchased product (and, if selected, variant) -- independent of the live Product/ProductVariant rows. */
export interface OrderItem {
  /** The line's own id: refunds name the lines that came back by it. */
  id: string;
  productId: string;
  productName: string;
  productSku: string;
  /** Set when this line was for a specific variant. */
  variantId: string | null;
  variantSku: string | null;
  variantAttributes: Record<string, string> | null;
  unitPrice: string;
  quantity: number;
  lineTotal: string;
  /** Units of this line sent back (and put back into stock) across refunds. */
  returnedQuantity: number;
}

/** How a refund was paid back. */
export type RefundMethod = "BANK_TRANSFER" | "JAZZCASH" | "EASYPAISA";

/** Money paid back on a delivered order, and the lines that came back with it. */
export interface OrderRefund {
  id: string;
  amount: string;
  method: RefundMethod;
  /** The bank or wallet transaction ID, if any. */
  reference: string | null;
  items: { orderItemId: string; quantity: number }[];
  createdAt: string;
}

export interface Order {
  id: string;
  status: OrderStatus;
  /** Confirmed at checkout because its number has a clean record, not by staff after a call. */
  autoConfirmed: boolean;
  /** Paid back so far: the sum of `refunds`. "0.00" when nothing has been refunded. */
  refundedTotal: string;
  /** Oldest first. */
  refunds: OrderRefund[];
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  items: OrderItem[];
  subtotal: string;
  /** The delivery charge at placement; "0.00" when delivery was free. */
  shippingFee: string;
  /** subtotal + shippingFee -- what the customer pays. */
  total: string;
  currency: string;
  /** Where order updates go: the account's email, or the one a guest entered. */
  email: string;
  /** true when placed without an account. */
  isGuest: boolean;
  shippingAddress: ShippingAddress;
  /** null when billing goes to the delivery address. */
  billingAddress: BillingAddress | null;
  createdAt: string;
  updatedAt: string;
}

/**
 * `POST /orders/checkout`'s response. A guest also gets `accessToken`, the
 * only way to view or cancel the order later (`?token=` on
 * `GET /orders/:id` and `PATCH /orders/:id/cancel`) -- it's shown once and
 * never stored in readable form.
 */
export interface PlacedOrder extends Order {
  accessToken?: string;
}

/**
 * Staff-only (`GET /orders/:id/customer-history`): the other orders sent to
 * the same mobile number, to spot customers who refuse cash-on-delivery
 * parcels before shipping them another.
 */
export interface CustomerOrderHistory {
  phone: string | null;
  /** Other orders to this phone, not counting the one asked about. */
  orders: number;
  delivered: number;
  cancelled: number;
  returned: number;
}

/**
 * `POST /orders/track`: what "Track your order" shows to someone who knows
 * an order's number and mobile number -- its progress and contents, but no
 * address, email or phone, so a guessed number reveals nothing personal.
 */
export interface OrderTracking {
  /** "#1A2B3C4D". */
  reference: string;
  status: OrderStatus;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  items: {
    productName: string;
    variantAttributes: Record<string, string> | null;
    quantity: number;
  }[];
  total: string;
  /** Paid back so far ("0.00" when nothing) -- the amount only, not how or where to. */
  refundedTotal: string;
  currency: string;
  /** Where it's going, at city level only. */
  city: string;
  createdAt: string;
  updatedAt: string;
}

/** One thing that's running low on stock, for the staff dashboard. */
export interface LowStockItem {
  productId: string;
  productName: string;
  /** e.g. "Color: Red · Size: M" for a variant; null for a product's own stock. */
  variant: string | null;
  sku: string;
  quantityAvailable: number;
}

/** `GET /dashboard` (staff only): what needs attention today. */
export interface DashboardSummary {
  orders: { toConfirm: number; toShip: number; outForDelivery: number };
  /** On-sale products (or their variants) with `threshold` or fewer left, lowest first; at most 8 listed. */
  lowStock: { threshold: number; count: number; items: LowStockItem[] };
  reviews: { lastSevenDays: number };
}
