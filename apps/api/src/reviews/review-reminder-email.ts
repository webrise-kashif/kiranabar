import type { EmailMessage } from "../email/email.service";
import { escapeHtml } from "../email/escape-html";
import { STORE_DETAILS } from "../email/store-details";
import { orderReference } from "../orders/order.mapper";

/**
 * A few days after delivery: asks an account customer to review what they
 * bought, linking straight to each product's review form. Like the other
 * emails: simple HTML with inline styles, a text version, and everything
 * people typed escaped.
 */
export function reviewReminderEmail(input: {
  orderId: string;
  email: string;
  name: string;
  products: { name: string; slug: string }[];
  storeUrl: string;
}): EmailMessage {
  const reference = orderReference(input.orderId);
  const links = input.products.map((product) => ({
    name: product.name,
    url: `${input.storeUrl}/products/${product.slug}#reviews`,
  }));
  const greeting = `Hi ${input.name}, we hope you're enjoying your order.`;
  const ask =
    "It only takes a minute to tell other shoppers what you think — and it helps us a lot.";
  const whatsappUrl = `https://wa.me/${STORE_DETAILS.whatsapp}`;
  const e = escapeHtml;

  const html = `<!doctype html>
<html lang="en">
<body style="margin:0;padding:0;background:#f3f4f6;">
<div style="max-width:600px;margin:0 auto;padding:24px 16px;font-family:Arial,Helvetica,sans-serif;font-size:14px;color:#374151;">
  <p style="margin:0 0 16px;font-size:20px;font-weight:700;color:#111827;">${e(STORE_DETAILS.name)}</p>
  <div style="background:#ffffff;border-radius:8px;padding:24px;">
    <h1 style="margin:0 0 8px;font-size:20px;color:#111827;">How's your order?</h1>
    <p style="margin:0 0 4px;">${e(greeting)}</p>
    <p style="margin:0 0 16px;line-height:1.6;">${e(ask)}</p>
    ${links
      .map(
        (link) =>
          `<p style="margin:0 0 10px;padding:12px;border:1px solid #e5e7eb;border-radius:6px;"><strong style="color:#111827;">${e(link.name)}</strong><br><a href="${e(link.url)}" style="display:inline-block;margin-top:8px;padding:8px 14px;border-radius:6px;background:#5a75bd;color:#ffffff;font-weight:600;text-decoration:none;">Write a review</a></p>`,
      )
      .join("\n    ")}
    <p style="margin:16px 0 0;font-size:12px;color:#6b7280;">Order ${e(reference)}</p>
  </div>
  <p style="margin:20px 0 0;line-height:1.6;">Something not right with your order? <a href="${e(whatsappUrl)}" style="color:#5a75bd;">WhatsApp us</a> or email <a href="mailto:${e(STORE_DETAILS.email)}" style="color:#5a75bd;">${e(STORE_DETAILS.email)}</a> — we'd rather fix it.</p>
</div>
</body>
</html>
`;

  const text = [
    "How's your order?",
    "",
    greeting,
    ask,
    "",
    ...links.map((link) => `${link.name}: ${link.url}`),
    "",
    `Order ${reference}`,
    `Something not right? WhatsApp ${whatsappUrl} or email ${STORE_DETAILS.email}.`,
    "",
  ].join("\n");

  return {
    to: input.email,
    subject: `How's your order ${reference}? Tell other shoppers`,
    html,
    text,
  };
}
