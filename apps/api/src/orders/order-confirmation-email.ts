import type { EmailWording, Order, StoreContact } from "@kiranabar/types";
import type { EmailMessage } from "../email/email.service";
import { escapeHtml } from "../email/escape-html";
import { STORE_NAME } from "../email/store-details";
import { fillWording, paragraphs } from "../settings/email-wording";
import { addressLines, describeVariant, formatPhone } from "./email-format";
import { orderReference } from "./order.mapper";
import { formatRupees } from "./money";

/**
 * The email a customer gets as soon as they place an order: what they
 * ordered, what they'll pay on delivery, what happens next, and links back
 * to the order. A guest's "View your order" link carries their access
 * token -- this email is how they keep it.
 *
 * Mail apps ignore stylesheets, so the HTML uses tables and inline styles
 * (the store's Tailwind-only rule is for its web pages). Everything a
 * customer or staff member typed is escaped.
 */
export function orderConfirmationEmail(
  order: Order,
  links: { storeUrl: string; accessToken?: string; wording: EmailWording; contact: StoreContact },
): EmailMessage {
  // The store's contact details, as saved in the admin.
  const contact = links.contact;
  const whatsappDigits = contact.whatsapp.replace(/^\+/, "");
  const phoneDisplay = formatPhone(contact.phone);
  const reference = orderReference(order.id);
  const name = order.shippingAddress.recipientName;
  // The staff's wording, filled in for this customer; what happens next is
  // the order's own (its phone number), so it's added after it.
  const fill = (text: string) => fillWording(text, { order: reference, name });
  const heading = fill(links.wording.heading);
  const message = paragraphs(fill(links.wording.message));
  const phone = order.shippingAddress.phone ? formatPhone(order.shippingAddress.phone) : null;
  const orderUrl = `${links.storeUrl}/orders/${order.id}${
    links.accessToken ? `?token=${encodeURIComponent(links.accessToken)}` : ""
  }`;
  const trackUrl = `${links.storeUrl}/track-order?order=${encodeURIComponent(reference)}`;
  const returnsUrl = `${links.storeUrl}/policies/returns`;
  const whatsappUrl = `https://wa.me/${whatsappDigits}`;

  const items = order.items.map((item) => ({
    label: `${item.productName}${
      item.variantAttributes ? ` (${describeVariant(item.variantAttributes)})` : ""
    } × ${item.quantity}`,
    amount: formatRupees(item.lineTotal),
  }));
  const delivery = Number(order.shippingFee) === 0 ? "Free" : formatRupees(order.shippingFee);
  const total = formatRupees(order.total);
  // A returning customer with a clean record is confirmed without a call.
  const nextSteps = order.autoConfirmed
    ? "Your order is confirmed and we'll send it out soon. Delivery usually takes 3–5 working days."
    : `${
        phone
          ? `We'll call you on ${phone} to confirm your order`
          : "We'll be in touch to confirm your order"
      }, then send it out. Delivery usually takes 3–5 working days.`;
  const cashDue = `Cash on delivery: please have ${total} ready when your order arrives.`;
  const delivering = addressLines(order.shippingAddress);
  const billing = order.billingAddress ? addressLines(order.billingAddress) : null;

  const e = escapeHtml;
  const cell = "padding:8px 0;border-bottom:1px solid #eee;";
  const button = (href: string, label: string, primary: boolean) =>
    `<a href="${e(href)}" style="display:inline-block;margin:0 8px 8px 0;padding:10px 18px;border-radius:6px;font-weight:600;text-decoration:none;${
      primary
        ? "background:#5a75bd;color:#ffffff;"
        : "background:#ffffff;color:#5a75bd;border:1px solid #5a75bd;"
    }">${e(label)}</a>`;
  const block = (title: string, lines: string[]) =>
    `<h2 style="margin:24px 0 8px;font-size:15px;color:#111827;">${e(title)}</h2><p style="margin:0;line-height:1.6;">${lines.map(e).join("<br>")}</p>`;

  const html = `<!doctype html>
<html lang="en">
<body style="margin:0;padding:0;background:#f3f4f6;">
<div style="max-width:600px;margin:0 auto;padding:24px 16px;font-family:Arial,Helvetica,sans-serif;font-size:14px;color:#374151;">
  <p style="margin:0 0 16px;font-size:20px;font-weight:700;color:#111827;">${e(STORE_NAME)}</p>
  <div style="background:#ffffff;border-radius:8px;padding:24px;">
    <h1 style="margin:0 0 8px;font-size:20px;color:#111827;">${e(heading)}</h1>
    ${message.map((line) => `<p style="margin:0 0 4px;line-height:1.6;">${e(line).replaceAll("\n", "<br>")}</p>`).join("\n    ")}
    <p style="margin:0 0 20px;line-height:1.6;">${e(nextSteps)}</p>

    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;">
      ${items
        .map(
          (item) =>
            `<tr><td style="${cell}">${e(item.label)}</td><td style="${cell}text-align:right;white-space:nowrap;">${e(item.amount)}</td></tr>`,
        )
        .join("\n      ")}
      <tr><td style="padding:8px 0 0;">Subtotal</td><td style="padding:8px 0 0;text-align:right;">${e(formatRupees(order.subtotal))}</td></tr>
      <tr><td style="padding:4px 0;">Delivery</td><td style="padding:4px 0;text-align:right;">${e(delivery)}</td></tr>
      <tr><td style="padding:8px 0;font-weight:700;color:#111827;border-top:1px solid #ddd;">Total</td><td style="padding:8px 0;font-weight:700;color:#111827;border-top:1px solid #ddd;text-align:right;">${e(total)}</td></tr>
    </table>
    <p style="margin:12px 0 0;padding:12px;background:#f5f7fc;border-radius:6px;">${e(cashDue)}</p>

    ${block("Delivering to", delivering)}
    ${billing ? block("Billing address", billing) : ""}

    <p style="margin:24px 0 0;">${button(orderUrl, "View your order", true)}${button(trackUrl, "Track your order", false)}</p>
  </div>

  <p style="margin:20px 0 4px;line-height:1.6;">Questions? <a href="${e(whatsappUrl)}" style="color:#5a75bd;">WhatsApp us</a>, call ${e(phoneDisplay)} or email <a href="mailto:${e(contact.email)}" style="color:#5a75bd;">${e(contact.email)}</a> — ${e(contact.hours)}.</p>
  <p style="margin:0;font-size:12px;color:#6b7280;">Need to return something? See our <a href="${e(returnsUrl)}" style="color:#5a75bd;">returns &amp; exchange policy</a>.</p>
</div>
</body>
</html>
`;

  const text = [
    heading,
    "",
    message.join("\n\n"),
    nextSteps,
    "",
    ...items.map((item) => `${item.label}  ${item.amount}`),
    `Subtotal  ${formatRupees(order.subtotal)}`,
    `Delivery  ${delivery}`,
    `Total  ${total}`,
    "",
    cashDue,
    "",
    "Delivering to:",
    ...delivering,
    ...(billing ? ["", "Billing address:", ...billing] : []),
    "",
    `View your order: ${orderUrl}`,
    `Track your order: ${trackUrl}`,
    "",
    `Questions? WhatsApp ${whatsappUrl}, call ${phoneDisplay} or email ${contact.email} (${contact.hours}).`,
    `Returns & exchange policy: ${returnsUrl}`,
    "",
  ].join("\n");

  return {
    to: order.email,
    subject: fill(links.wording.subject),
    html,
    text,
    kind: "ORDER_PLACED",
    orderId: order.id,
  };
}
