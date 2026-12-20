import type { EmailMessage } from "../email/email.service";
import { escapeHtml } from "../email/escape-html";
import { STORE_DETAILS } from "../email/store-details";

/** An item an order just took down to the warning level or below. */
export interface RanLow {
  productName: string;
  /** e.g. "Color: Red · Size: M"; null for a product without variants. */
  variant: string | null;
  sku: string;
  left: number;
}

const label = (item: RanLow) =>
  item.variant ? `${item.productName} (${item.variant})` : item.productName;
const leftText = (item: RanLow) => (item.left === 0 ? "Sold out" : `${item.left} left`);

/**
 * Tells the staff that an order just took something on sale down to the
 * low-stock level they chose, or sold it out -- sent as it crosses the
 * level and as it sells out, not on every order in between. Links to the admin's Products list,
 * filtered to what's running low.
 */
export function lowStockEmail(
  items: RanLow[],
  options: { to: string[]; adminUrl: string; threshold: number },
): EmailMessage {
  const [only] = items;
  const subject =
    items.length === 1 && only
      ? only.left === 0
        ? `Sold out: ${label(only)}`
        : `Running low: ${only.productName} — ${only.left} left`
      : `Running low: ${items.length} items`;
  const listUrl = `${options.adminUrl}/products?stock=low`;
  const why = `Each has ${options.threshold} or fewer left now — the level set in Settings → Delivery & payment.`;
  const e = escapeHtml;

  const html = `<!doctype html>
<html lang="en">
<body style="margin:0;padding:0;background:#f3f4f6;">
<div style="max-width:600px;margin:0 auto;padding:24px 16px;font-family:Arial,Helvetica,sans-serif;font-size:14px;color:#374151;">
  <div style="background:#ffffff;border-radius:8px;padding:24px;">
    <h1 style="margin:0 0 8px;font-size:20px;color:#111827;">${e(subject)}</h1>
    <p style="margin:0 0 16px;color:#6b7280;">${e(why)}</p>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;">
      ${items
        .map(
          (item) =>
            `<tr><td style="padding:8px 0;border-bottom:1px solid #eee;">${e(label(item))}<br><span style="font-size:12px;color:#6b7280;">${e(item.sku)}</span></td><td style="padding:8px 0;border-bottom:1px solid #eee;text-align:right;white-space:nowrap;font-weight:700;color:${item.left === 0 ? "#b91c1c" : "#b45309"};">${e(leftText(item))}</td></tr>`,
        )
        .join("\n      ")}
    </table>
    <p style="margin:24px 0 0;"><a href="${e(listUrl)}" style="display:inline-block;padding:10px 18px;border-radius:6px;background:#5a75bd;color:#ffffff;font-weight:600;text-decoration:none;">See what's running low</a></p>
  </div>
  <p style="margin:16px 0 0;font-size:12px;color:#6b7280;">${e(STORE_DETAILS.name)} admin</p>
</div>
</body>
</html>
`;

  const text = [
    subject,
    why,
    "",
    ...items.map((item) => `${label(item)} — ${item.sku} — ${leftText(item)}`),
    "",
    `See what's running low: ${listUrl}`,
    "",
  ].join("\n");

  return { to: options.to.join(", "), subject, html, text, kind: "LOW_STOCK" };
}
