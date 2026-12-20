import type { EmailKind, EmailWording, Order, OrderStatus, StoreContact } from "@kiranabar/types";
import type { EmailMessage } from "../email/email.service";
import { escapeHtml } from "../email/escape-html";
import { STORE_NAME } from "../email/store-details";
import { fillWording, paragraphs } from "../settings/email-wording";
import { describeVariant, formatPhone } from "./email-format";
import { formatRupees } from "./money";
import { orderReference } from "./order.mapper";

/** The email each move sends. Statuses without one (PLACED, RETURNED) send nothing. */
const KINDS: Partial<Record<OrderStatus, EmailKind>> = {
  CONFIRMED: "ORDER_CONFIRMED",
  SHIPPED: "ORDER_SHIPPED",
  DELIVERED: "ORDER_DELIVERED",
  CANCELLED: "ORDER_CANCELLED",
};

/** Which customer email a move to this status sends, if any. */
export function statusEmailKind(status: OrderStatus): EmailKind | null {
  return KINDS[status] ?? null;
}

/** Remind them of the cash due -- only while it's still to be paid. */
const CASH_REMINDER: ReadonlySet<OrderStatus> = new Set(["CONFIRMED", "SHIPPED"]);

/**
 * The email a customer gets when their order moves on: confirmed, shipped,
 * delivered, or cancelled (by the store or by them). A refused parcel
 * (RETURNED) sends nothing. A guest's link goes to "Track your order":
 * their private order link exists only as a hash, so it can't be resent.
 */
export function orderStatusEmail(
  order: Order,
  links: { storeUrl: string; wording: EmailWording; contact: StoreContact },
): EmailMessage | null {
  // The store's contact details, as saved in the admin.
  const contact = links.contact;
  const whatsappDigits = contact.whatsapp.replace(/^\+/, "");
  const phoneDisplay = formatPhone(contact.phone);
  if (!statusEmailKind(order.status)) return null;

  const reference = orderReference(order.id);
  const name = order.shippingAddress.recipientName;
  // The staff's wording for this email, filled in for this customer.
  const fill = (text: string) => fillWording(text, { order: reference, name });
  const heading = fill(links.wording.heading);
  const message = paragraphs(fill(links.wording.message));
  const total = formatRupees(order.total);
  const orderUrl = order.isGuest
    ? `${links.storeUrl}/track-order?order=${encodeURIComponent(reference)}`
    : `${links.storeUrl}/orders/${order.id}`;
  const whatsappUrl = `https://wa.me/${whatsappDigits}`;
  const returnsUrl = `${links.storeUrl}/policies/returns`;
  const delivered = order.status === "DELIVERED";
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
  const cash = CASH_REMINDER.has(order.status)
    ? `Cash on delivery: please have ${total} ready when your order arrives.`
    : null;

  const e = escapeHtml;
  const html = `<!doctype html>
<html lang="en">
<body style="margin:0;padding:0;background:#f3f4f6;">
<div style="max-width:600px;margin:0 auto;padding:24px 16px;font-family:Arial,Helvetica,sans-serif;font-size:14px;color:#374151;">
  <p style="margin:0 0 16px;font-size:20px;font-weight:700;color:#111827;">${e(STORE_NAME)}</p>
  <div style="background:#ffffff;border-radius:8px;padding:24px;">
    <h1 style="margin:0 0 8px;font-size:20px;color:#111827;">${e(heading)}</h1>
    <p style="margin:0 0 4px;">Order <strong>${e(reference)}</strong></p>
    ${message.map((line) => `<p style="margin:8px 0;line-height:1.6;">${e(line).replaceAll("\n", "<br>")}</p>`).join("\n    ")}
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

  <p style="margin:20px 0 4px;line-height:1.6;">Questions? <a href="${e(whatsappUrl)}" style="color:#5a75bd;">WhatsApp us</a>, call ${e(phoneDisplay)} or email <a href="mailto:${e(contact.email)}" style="color:#5a75bd;">${e(contact.email)}</a> — ${e(contact.hours)}.</p>
  ${delivered ? `<p style="margin:0;font-size:12px;color:#6b7280;">Something not right? See our <a href="${e(returnsUrl)}" style="color:#5a75bd;">returns &amp; exchange policy</a>.</p>` : ""}
</div>
</body>
</html>
`;

  const text = [
    heading,
    `Order ${reference}`,
    "",
    message.join("\n\n"),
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
    `Questions? WhatsApp ${whatsappUrl}, call ${phoneDisplay} or email ${contact.email} (${contact.hours}).`,
    ...(delivered ? [`Returns & exchange policy: ${returnsUrl}`] : []),
    "",
  ].join("\n");

  return {
    to: order.email,
    subject: fill(links.wording.subject),
    html,
    text,
    kind: statusEmailKind(order.status) ?? undefined,
    orderId: order.id,
  };
}
