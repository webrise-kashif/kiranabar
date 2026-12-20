import type { CustomerOrderHistory, Order } from "@kiranabar/types";
import type { EmailMessage } from "../email/email.service";
import { escapeHtml } from "../email/escape-html";
import { addressLines, describeVariant, formatPhone } from "./email-format";
import { formatRupees } from "./money";
import { orderReference } from "./order.mapper";

/** The admin order page's history note, in words for an email. */
function historyNote(
  history: CustomerOrderHistory | null,
): { line: string; warning: string | null } | null {
  if (!history || !history.phone) return null;
  if (history.orders === 0) return { line: "First order from this number.", warning: null };
  const line = `${history.orders} earlier ${history.orders === 1 ? "order" : "orders"} from this number: ${history.delivered} delivered, ${history.returned} returned, ${history.cancelled} cancelled.`;
  const risky = history.returned > 0 || history.cancelled > 0;
  return { line, warning: risky ? "Some were refused or cancelled — confirm carefully." : null };
}

/** No call needed: the number has a clean record (see OrdersService). */
const AUTO_CONFIRMED = "Confirmed automatically — returning customer with a clean record";

/**
 * The store's heads-up about a new order: everything needed for the
 * confirmation call (tap-to-call, WhatsApp, the number's order history),
 * what to pack, and a link to the order in the admin portal. Replies go to
 * the customer. Like the customer's email: tables, inline styles, a text
 * version, and everything the customer typed escaped.
 */
export function newOrderEmail(
  order: Order,
  options: { to: string[]; adminUrl: string; history: CustomerOrderHistory | null },
): EmailMessage {
  const reference = orderReference(order.id);
  const address = order.shippingAddress;
  const total = formatRupees(order.total);
  const phone = address.phone;
  const phoneDisplay = phone ? formatPhone(phone) : null;
  const adminOrderUrl = `${options.adminUrl}/orders/${order.id}`;
  const account = order.isGuest ? "Guest checkout" : "Customer account";
  const history = historyNote(options.history);

  const items = order.items.map((item) => ({
    label: `${item.productName}${
      item.variantAttributes ? ` (${describeVariant(item.variantAttributes)})` : ""
    } × ${item.quantity}`,
    sku: item.variantSku ?? item.productSku,
    amount: formatRupees(item.lineTotal),
  }));
  const delivery = Number(order.shippingFee) === 0 ? "Free" : formatRupees(order.shippingFee);
  const cash = `Cash on delivery: collect ${total}`;
  const delivering = addressLines(address);
  const billing = order.billingAddress ? addressLines(order.billingAddress) : null;

  const e = escapeHtml;
  const link = (href: string, label: string) =>
    `<a href="${e(href)}" style="color:#5a75bd;">${e(label)}</a>`;
  const cell = "padding:8px 0;border-bottom:1px solid #eee;";
  const block = (title: string, lines: string[]) =>
    `<h2 style="margin:20px 0 6px;font-size:15px;color:#111827;">${e(title)}</h2><p style="margin:0;line-height:1.6;">${lines.map(e).join("<br>")}</p>`;

  const html = `<!doctype html>
<html lang="en">
<body style="margin:0;padding:0;background:#f3f4f6;">
<div style="max-width:600px;margin:0 auto;padding:24px 16px;font-family:Arial,Helvetica,sans-serif;font-size:14px;color:#374151;">
  <div style="background:#ffffff;border-radius:8px;padding:24px;">
    <h1 style="margin:0 0 4px;font-size:20px;color:#111827;">New order ${e(reference)} — ${e(total)}</h1>
    <p style="margin:0 0 16px;color:#6b7280;">${e(account)} · ${e(address.city)}, ${e(address.state)}</p>

    <div style="padding:16px;background:#f5f7fc;border-radius:6px;">
      <p style="margin:0 0 6px;font-weight:700;color:#111827;">${e(order.autoConfirmed ? `${AUTO_CONFIRMED}: ${address.recipientName}` : `Call to confirm: ${address.recipientName}`)}</p>
      <p style="margin:0;line-height:1.8;">${[
        phone && phoneDisplay
          ? `${link(`tel:${phone}`, phoneDisplay)} · ${link(`https://wa.me/${phone.replace(/^\+/, "")}`, "WhatsApp")}`
          : null,
        link(`mailto:${order.email}`, order.email),
      ]
        .filter(Boolean)
        .join("<br>")}</p>
      ${
        history
          ? `<p style="margin:10px 0 0;${history.warning ? "color:#92400e;" : "color:#4b5563;"}">${e(history.line)}${history.warning ? `<br><strong>${e(history.warning)}</strong>` : ""}</p>`
          : ""
      }
    </div>

    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-top:16px;border-collapse:collapse;">
      ${items
        .map(
          (item) =>
            `<tr><td style="${cell}">${e(item.label)}<br><span style="font-size:12px;color:#6b7280;">${e(item.sku)}</span></td><td style="${cell}text-align:right;white-space:nowrap;">${e(item.amount)}</td></tr>`,
        )
        .join("\n      ")}
      <tr><td style="padding:8px 0 0;">Subtotal</td><td style="padding:8px 0 0;text-align:right;">${e(formatRupees(order.subtotal))}</td></tr>
      <tr><td style="padding:4px 0;">Delivery</td><td style="padding:4px 0;text-align:right;">${e(delivery)}</td></tr>
      <tr><td style="padding:8px 0;font-weight:700;color:#111827;border-top:1px solid #ddd;">Total</td><td style="padding:8px 0;font-weight:700;color:#111827;border-top:1px solid #ddd;text-align:right;">${e(total)}</td></tr>
    </table>
    <p style="margin:8px 0 0;font-weight:600;">${e(cash)}</p>

    ${block("Deliver to", delivering)}
    ${billing ? block("Billing address", billing) : ""}

    <p style="margin:24px 0 0;"><a href="${e(adminOrderUrl)}" style="display:inline-block;padding:10px 18px;border-radius:6px;background:#5a75bd;color:#ffffff;font-weight:600;text-decoration:none;">Open in admin</a></p>
  </div>
</div>
</body>
</html>
`;

  const text = [
    `New order ${reference} — ${total}`,
    `${account} · ${address.city}, ${address.state}`,
    "",
    order.autoConfirmed
      ? `${AUTO_CONFIRMED}: ${phoneDisplay ?? "(no phone)"} — ${address.recipientName}`
      : `Call to confirm: ${phoneDisplay ?? "(no phone)"} — ${address.recipientName}`,
    `Email: ${order.email}`,
    ...(history ? [history.line, ...(history.warning ? [history.warning] : [])] : []),
    "",
    ...items.map((item) => `${item.label} [${item.sku}]  ${item.amount}`),
    `Subtotal  ${formatRupees(order.subtotal)}`,
    `Delivery  ${delivery}`,
    `Total  ${total}`,
    cash,
    "",
    "Deliver to:",
    ...delivering,
    ...(billing ? ["", "Billing address:", ...billing] : []),
    "",
    `Open in admin: ${adminOrderUrl}`,
    "",
  ].join("\n");

  return {
    to: options.to.join(", "),
    replyTo: order.email,
    subject: `New order ${reference} — ${total} — ${address.recipientName}, ${address.city}`,
    html,
    text,
    kind: "NEW_ORDER_TO_STORE",
    orderId: order.id,
  };
}
