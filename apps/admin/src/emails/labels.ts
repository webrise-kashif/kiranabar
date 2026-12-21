import type { EmailStatus } from "@kiranabar/types";
import type { BadgeTone } from "../components/Badge";

/** What each kind of email is called here. */
export const EMAIL_KIND_LABELS: Record<string, string> = {
  ORDER_PLACED: "Order confirmation",
  ORDER_CONFIRMED: "Order confirmed",
  ORDER_SHIPPED: "Order shipped",
  ORDER_DELIVERED: "Order delivered",
  ORDER_CANCELLED: "Order cancelled",
  REVIEW_REMINDER: "Review reminder",
  REFUND_SENT: "Refund sent",
  NEW_ORDER_TO_STORE: "New order (to you)",
  LOW_STOCK: "Low stock (to you)",
  PASSWORD_RESET: "Password reset",
};

export const kindLabel = (kind: string | null) => (kind && EMAIL_KIND_LABELS[kind]) || "Email";

export const EMAIL_STATUS: Record<EmailStatus, { label: string; tone: BadgeTone }> = {
  SENT: { label: "Sent", tone: "green" },
  FAILED: { label: "Failed", tone: "red" },
  SAVED: { label: "Saved to file", tone: "blue" },
  NOT_SENT: { label: "Not sent", tone: "gray" },
};
