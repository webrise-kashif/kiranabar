import type {
  EmailWording,
  Order,
  OrderRefund,
  RefundMethod,
  StoreContact,
} from "@kiranabar/types";
import type { EmailMessage } from "../email/email.service";
import { escapeHtml } from "../email/escape-html";
import { STORE_NAME } from "../email/store-details";
import { fillWording, paragraphs } from "../settings/email-wording";
import { describeVariant, formatPhone } from "./email-format";
import { formatRupees } from "./money";
import { orderReference } from "./order.mapper";

const METHOD_LABELS: Record<RefundMethod, string> = {
  BANK_TRANSFER: "Bank transfer",
  JAZZCASH: "JazzCash",
  EASYPAISA: "Easypaisa",
};

/**
 * Tells a customer a refund on their order has been sent: the staff's
 * wording, then the amount, how it was paid back and its reference, the
 * items that came back, and -- after more than one refund -- the total so
 * far. Like the other emails: simple inline-styled HTML, a text version,
 * everything people typed escaped.
 */
export function refundEmail(
  order: Order,
  refund: OrderRefund,
  links: { storeUrl: string; wording: EmailWording; contact: StoreContact },
): EmailMessage {
  // The store's contact details, as saved in the admin.
  const contact = links.contact;
  const whatsappDigits = contact.whatsapp.replace(/^\+/, "");
  const phoneDisplay = formatPhone(contact.phone);
  const reference = orderReference(order.id);
  const name = order.shippingAddress.recipientName;
  const fill = (text: string) => fillWording(text, { order: reference, name });
  const heading = fill(links.wording.heading);
  const message = paragraphs(fill(links.wording.message));

  const details = [
    `Refund: ${formatRupees(refund.amount)}`,
    `Paid by: ${METHOD_LABELS[refund.method]}`,
    ...(refund.reference ? [`Reference: ${refund.reference}`] : []),
  ];
  const returned = refund.items.flatMap(({ orderItemId, quantity }) => {
    const line = order.items.find((item) => item.id === orderItemId);
    if (!line) return [];
    const variant = line.variantAttributes ? ` (${describeVariant(line.variantAttributes)})` : "";
    return [`${line.productName}${variant} × ${quantity}`];
  });
  const soFar =
    order.refundedTotal !== refund.amount
      ? `Refunded so far on this order: ${formatRupees(order.refundedTotal)}`
      : null;
  const orderUrl = order.isGuest
    ? `${links.storeUrl}/track-order?order=${encodeURIComponent(reference)}`
    : `${links.storeUrl}/orders/${order.id}`;
  const whatsappUrl = `https://wa.me/${whatsappDigits}`;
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
    <p style="margin:16px 0 0;padding:12px;background:#f5f7fc;border-radius:6px;line-height:1.8;">${details.map(e).join("<br>")}</p>
    ${returned.length > 0 ? `<p style="margin:12px 0 0;line-height:1.6;">Returned: ${returned.map(e).join(", ")}</p>` : ""}
    ${soFar ? `<p style="margin:8px 0 0;color:#6b7280;">${e(soFar)}</p>` : ""}
    <p style="margin:24px 0 0;"><a href="${e(orderUrl)}" style="display:inline-block;padding:10px 18px;border-radius:6px;background:#5a75bd;color:#ffffff;font-weight:600;text-decoration:none;">${order.isGuest ? "Track your order" : "View your order"}</a></p>
  </div>

  <p style="margin:20px 0 0;line-height:1.6;">Questions about your refund? <a href="${e(whatsappUrl)}" style="color:#5a75bd;">WhatsApp us</a>, call ${e(phoneDisplay)} or email <a href="mailto:${e(contact.email)}" style="color:#5a75bd;">${e(contact.email)}</a> — ${e(contact.hours)}.</p>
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
    ...details,
    ...(returned.length > 0 ? [`Returned: ${returned.join(", ")}`] : []),
    ...(soFar ? [soFar] : []),
    "",
    `${order.isGuest ? "Track your order" : "View your order"}: ${orderUrl}`,
    "",
    `Questions? WhatsApp ${whatsappUrl}, call ${phoneDisplay} or email ${contact.email}.`,
    "",
  ].join("\n");

  return {
    to: order.email,
    subject: fill(links.wording.subject),
    html,
    text,
    kind: "REFUND_SENT",
    orderId: order.id,
  };
}
