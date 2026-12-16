import type { OrderStatus } from "@kiranabar/types";

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  PLACED: "Placed",
  CONFIRMED: "Confirmed",
  SHIPPED: "Shipped",
  DELIVERED: "Delivered",
  CANCELLED: "Cancelled",
  RETURNED: "Returned",
};

export interface OrderAction {
  to: OrderStatus;
  label: string;
  variant: "primary" | "danger";
  /** Asked before a move that takes the order off the road (stock goes back on sale). */
  confirm?: string;
}

const CANCEL: OrderAction = {
  to: "CANCELLED",
  label: "Cancel order",
  variant: "danger",
  confirm: "Cancel this order? Its stock goes back on sale.",
};

/**
 * Mirrors OrdersService's ALLOWED_MOVES (apps/api/src/orders/orders.service.ts)
 * so the UI only ever offers a legal move. The backend is still the source
 * of truth/enforcement; this only avoids showing a button that would 409.
 */
export const ORDER_ACTIONS: Record<OrderStatus, OrderAction[]> = {
  PLACED: [{ to: "CONFIRMED", label: "Confirm order", variant: "primary" }, CANCEL],
  CONFIRMED: [{ to: "SHIPPED", label: "Mark as shipped", variant: "primary" }, CANCEL],
  SHIPPED: [
    { to: "DELIVERED", label: "Mark as delivered", variant: "primary" },
    {
      to: "RETURNED",
      label: "Mark as returned",
      variant: "danger",
      confirm: "Mark this order as returned (refused or sent back)? Its stock goes back on sale.",
    },
  ],
  DELIVERED: [],
  CANCELLED: [],
  RETURNED: [],
};

/**
 * Which of the moves on offer email the customer -- mirrors the API's
 * order-status-email.ts (confirmed, shipped, delivered and cancelled do;
 * returned doesn't). Statuses with no moves left have no note.
 */
export const CUSTOMER_EMAIL_NOTES: Partial<Record<OrderStatus, string>> = {
  PLACED: "Confirming or cancelling emails the customer.",
  CONFIRMED: "Shipping or cancelling emails the customer.",
  SHIPPED: "Marking as delivered emails the customer. Marking as returned doesn't.",
};

/** "+923001234567" -> "+92 300 1234567", the way people write it. */
export function formatPhone(phone: string): string {
  return /^\+923\d{9}$/.test(phone)
    ? `${phone.slice(0, 3)} ${phone.slice(3, 6)} ${phone.slice(6)}`
    : phone;
}
