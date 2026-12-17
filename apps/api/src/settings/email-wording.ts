import type { EmailKind, EmailWording } from "@kiranabar/types";

/**
 * Each customer email's wording until staff change it -- what the store
 * has always sent. `{order}` and `{name}` are filled in for each customer.
 */
export const DEFAULT_EMAIL_WORDING: Record<EmailKind, EmailWording> = {
  ORDER_PLACED: {
    subject: "We've received your order {order}",
    heading: "Thank you for your order, {name}!",
    message: "We've received your order {order}.",
  },
  ORDER_CONFIRMED: {
    subject: "Your order {order} is confirmed",
    heading: "Your order is confirmed, {name}",
    message:
      "Thanks for confirming. We're preparing your order and will send it out soon — delivery usually takes 3–5 working days.",
  },
  ORDER_SHIPPED: {
    subject: "Your order {order} is on its way",
    heading: "Your order is on its way, {name}",
    message: "Please keep your phone on — the courier may call before delivering.",
  },
  ORDER_DELIVERED: {
    subject: "Your order {order} has been delivered",
    heading: "Your order has been delivered, {name}",
    message: "We hope you love it. Thank you for shopping with us!",
  },
  ORDER_CANCELLED: {
    subject: "Your order {order} has been cancelled",
    heading: "Your order has been cancelled, {name}",
    message:
      "Nothing is due, and nothing will be delivered. If you didn't expect this, please get in touch — we're happy to help.",
  },
  REVIEW_REMINDER: {
    subject: "How's your order {order}? Tell other shoppers",
    heading: "How's your order?",
    message:
      "Hi {name}, we hope you're enjoying your order.\n\nIt only takes a minute to tell other shoppers what you think — and it helps us a lot.",
  },
  REFUND_SENT: {
    subject: "Your refund for order {order} is on its way",
    heading: "Your refund has been sent, {name}",
    message:
      "We've sent your refund. Depending on your bank or wallet, it may take a little while to show in your account.",
  },
};

/** Fills in `{order}` and `{name}`. Escaping is left to the email (HTML or text). */
export function fillWording(text: string, values: { order: string; name: string }): string {
  return text.replaceAll("{order}", values.order).replaceAll("{name}", values.name);
}

/** A message's paragraphs: a blank line starts a new one. */
export function paragraphs(message: string): string[] {
  return message
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);
}
