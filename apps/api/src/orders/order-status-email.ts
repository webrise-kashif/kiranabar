import type { Order, OrderStatus } from "@kiranabar/types";
import type { EmailMessage } from "../email/email.service";
import { escapeHtml } from "../email/escape-html";
import { STORE_DETAILS } from "../email/store-details";
import { describeVariant } from "./email-format";
import { formatRupees } from "./money";
import { orderReference } from "./order.mapper";

interface StatusCopy {
  subject: (reference: string) => string;
  heading: (name: string) => string;
  lines: string[];
  /** Remind them of the cash due -- only while it's still to be paid. */
  cashReminder: boolean;
}

/** What each move tells the customer. Statuses without an entry send nothing. */
const COPY: Partial<Record<OrderStatus, StatusCopy>> = {
  CONFIRMED: {
    subject: (reference) => `Your order ${reference} is confirmed`,
    heading: (name) => `Your order is confirmed, ${name}`,
    lines: [
      "Thanks for confirming. We're preparing your order and will send it out soon — delivery usually takes 3–5 working days.",
    ],
    cashReminder: true,
  },
  SHIPPED: {
    subject: (reference) => `Your order ${reference} is on its way`,
    heading: (name) => `Your order is on its way, ${name}`,
    lines: ["Please keep your phone on — the courier may call before delivering."],
    cashReminder: true,
  },
  DELIVERED: {
    subject: (reference) => `Your order ${reference} has been delivered`,
    heading: (name) => `Your order has been delivered, ${name}`,
    lines: ["We hope you love it. Thank you for shopping with us!"],
    cashReminder: false,
  },
  CANCELLED: {
    subject: (reference) => `Your order ${reference} has been cancelled`,
    heading: (name) => `Your order has been cancelled, ${name}`,
    lines: [
      "Nothing is due, and nothing will be delivered. If you didn't expect this, please get in touch — we're happy to help.",
    ],
    cashReminder: false,
  },
};

/**
 * The email a customer gets when their order moves on: confirmed, shipped,
 * delivered, or cancelled (by the store or by them). A refused parcel
 * (RETURNED) sends nothing. A guest's link goes to "Track your order":
 * their private order link exists only as a hash, so it can't be resent.
 */
export function orderStatusEmail(order: Order, links: { storeUrl: string }): EmailMessage | null {
  const copy = COPY[order.status];
  if (!copy) return null;

  const reference = orderReference(order.id);
  const name = order.shippingAddress.recipientName;
  const total = formatRupees(order.total);
  const orderUrl = order.isGuest
    ? `${links.storeUrl}/track-order?order=${encodeURIComponent(reference)}`
    : `${links.storeUrl}/orders/${order.id}`;
  const whatsappUrl = `https://wa.me/${STORE_DETAILS.whatsapp}`;
  const returnsUrl = `${links.storeUrl}/policies/returns`;
  const delivered = order.status === "DELIVERED";
  // Reviews need an account (they're tied to a buyer); guests aren't asked.
  // Reviews need an account (they're tied to a buyer); guests aren't asked.
  const reviewLinks =
    delivered && !order.isGuest
      ? [...new Map(order.items.map((item) => [item.productId, item.productName])).entries()].map(
          ([productId, productName]) => ({
            url: `${links.storeUrl}/products/${productId}#reviews`,
            name: productName,
          }),
        )
      : [];

  const items = order.items.map(
    (item) =>
      `${item.productName}${
        item.variantAttributes ? ` (${describeVariant(item.variantAttributes)})` : ""
      } × ${item.quantity}`,
  );
  const cash = copy.cashReminder
    ? `Cash on delivery: please have ${total} ready when your order arrives.`
    : null;

  const e = escapeHtml;
  const html = `<!doctype html>
<html lang="en">
<body style="margin:0;padding:0;background:#f3f4f6;">
<div style="max-width:600px;margin:0 auto;padding:24px 16px;font-family:Arial,Helvetica,sans-serif;font-size:14px;color:#374151;">
  <p style="margin:0 0 16px;font-size:20px;font-weight:700;color:#111827;">${e(STORE_DETAILS.name)}</p>
  <div style="background:#ffffff;border-radius:8px;padding:24px;">
    <h1 style="margin:0 0 8px;font-size:20px;color:#111827;">${e(copy.heading(name))}</h1>
    <p style="margin:0 0 4px;">Order <strong>${e(reference)}</strong></p>
    ${copy.lines.map((line) => `<p style="margin:8px 0;line-height:1.6;">${e(line)}</p>`).join("\n    ")}
    <ul style="margin:16px 0 0;padding-left:20px;line-height:1.6;">${items.map((item) => `<li>${e(item)}</li>`).join("")}</ul>
    <p style="margin:8px 0 0;font-weight:700;color:#111827;">Total: ${e(total)}</p>
    ${cash ? `<p style="margin:12px 0 0;padding:12px;background:#f5f7fc;border-radius:6px;">${e(cash)}</p>` : ""}
    ${
      reviewLinks.length > 0
        ? `<p style="margin:16px 0 0;">Tell other shoppers what you think: ${reviewLinks
            .map((link) => `<a href="${e(link.url)}" style="color:#5a75bd;">${e(link.name)}</a>`)
            .join(", ")}.</p>`
        : ""
    }
    <p style="margin:24px 0 0;"><a href="${e(orderUrl)}" style="display:inline-block;padding:10px 18px;border-radius:6px;background:#5a75bd;color:#ffffff;font-weight:600;text-decoration:none;">${order.isGuest ? "Track your order" : "View your order"}</a></p>
  </div>

  <p style="margin:20px 0 4px;line-height:1.6;">Questions? <a href="${e(whatsappUrl)}" style="color:#5a75bd;">WhatsApp us</a>, call ${e(STORE_DETAILS.phoneDisplay)} or email <a href="mailto:${e(STORE_DETAILS.email)}" style="color:#5a75bd;">${e(STORE_DETAILS.email)}</a> — ${e(STORE_DETAILS.hours)}.</p>
  ${delivered ? `<p style="margin:0;font-size:12px;color:#6b7280;">Something not right? See our <a href="${e(returnsUrl)}" style="color:#5a75bd;">returns &amp; exchange policy</a>.</p>` : ""}
</div>
</body>
</html>
`;

  const text = [
    `${copy.heading(name)}`,
    `Order ${reference}`,
    "",
    ...copy.lines,
    "",
    ...items,
    `Total: ${total}`,
    ...(cash ? ["", cash] : []),
    ...(reviewLinks.length > 0
      ? [
          "",
          "Tell other shoppers what you think:",
          ...reviewLinks.map((link) => `${link.name}: ${link.url}`),
        ]
      : []),
    "",
    `${order.isGuest ? "Track your order" : "View your order"}: ${orderUrl}`,
    `Questions? WhatsApp ${whatsappUrl}, call ${STORE_DETAILS.phoneDisplay} or email ${STORE_DETAILS.email} (${STORE_DETAILS.hours}).`,
    ...(delivered ? [`Returns & exchange policy: ${returnsUrl}`] : []),
    "",
  ].join("\n");

  return { to: order.email, subject: copy.subject(reference), html, text };
}
