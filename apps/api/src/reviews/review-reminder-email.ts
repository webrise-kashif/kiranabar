import type { EmailWording, StoreContact } from "@kiranabar/types";
import type { EmailMessage } from "../email/email.service";
import { escapeHtml } from "../email/escape-html";
import { STORE_NAME } from "../email/store-details";
import { fillWording, paragraphs } from "../settings/email-wording";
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
  wording: EmailWording;
  contact: StoreContact;
}): EmailMessage {
  // The store's contact details, as saved in the admin.
  const contact = input.contact;
  const whatsappDigits = contact.whatsapp.replace(/^\+/, "");
  const reference = orderReference(input.orderId);
  // The staff's wording, filled in for this customer.
  const fill = (text: string) => fillWording(text, { order: reference, name: input.name });
  const heading = fill(input.wording.heading);
  const message = paragraphs(fill(input.wording.message));
  const links = input.products.map((product) => ({
    name: product.name,
    url: `${input.storeUrl}/products/${product.slug}#reviews`,
  }));
  const whatsappUrl = `https://wa.me/${whatsappDigits}`;
  const e = escapeHtml;

  const html = `<!doctype html>
<html lang="en">
<body style="margin:0;padding:0;background:#f3f4f6;">
<div style="max-width:600px;margin:0 auto;padding:24px 16px;font-family:Arial,Helvetica,sans-serif;font-size:14px;color:#374151;">
  <p style="margin:0 0 16px;font-size:20px;font-weight:700;color:#111827;">${e(STORE_NAME)}</p>
  <div style="background:#ffffff;border-radius:8px;padding:24px;">
    <h1 style="margin:0 0 8px;font-size:20px;color:#111827;">${e(heading)}</h1>
    ${message.map((line) => `<p style="margin:0 0 8px;line-height:1.6;">${e(line).replaceAll("\n", "<br>")}</p>`).join("\n    ")}
    ${links
      .map(
        (link) =>
          `<p style="margin:0 0 10px;padding:12px;border:1px solid #e5e7eb;border-radius:6px;"><strong style="color:#111827;">${e(link.name)}</strong><br><a href="${e(link.url)}" style="display:inline-block;margin-top:8px;padding:8px 14px;border-radius:6px;background:#5a75bd;color:#ffffff;font-weight:600;text-decoration:none;">Write a review</a></p>`,
      )
      .join("\n    ")}
    <p style="margin:16px 0 0;font-size:12px;color:#6b7280;">Order ${e(reference)}</p>
  </div>
  <p style="margin:20px 0 0;line-height:1.6;">Something not right with your order? <a href="${e(whatsappUrl)}" style="color:#5a75bd;">WhatsApp us</a> or email <a href="mailto:${e(contact.email)}" style="color:#5a75bd;">${e(contact.email)}</a> — we'd rather fix it.</p>
</div>
</body>
</html>
`;

  const text = [
    heading,
    "",
    message.join("\n\n"),
    "",
    ...links.map((link) => `${link.name}: ${link.url}`),
    "",
    `Order ${reference}`,
    `Something not right? WhatsApp ${whatsappUrl} or email ${contact.email}.`,
    "",
  ].join("\n");

  return {
    to: input.email,
    subject: fill(input.wording.subject),
    html,
    text,
    kind: "REVIEW_REMINDER",
    orderId: input.orderId,
  };
}
