import type { StoreContact } from "@kiranabar/types";
import type { EmailMessage } from "../email/email.service";
import { escapeHtml } from "../email/escape-html";
import { emailLogo, STORE_NAME } from "../email/store-details";

/**
 * The "forgot password?" email: a button to the page for choosing a new
 * password (the store's, or the admin's for staff -- the caller decides),
 * how long it lasts, and what to do if it wasn't them. A security email,
 * so its wording is fixed rather than staff-edited. Like the other emails:
 * simple inline-styled HTML and a text version.
 */
export function passwordResetEmail(input: {
  to: string;
  resetUrl: string;
  storeUrl: string;
  contact: StoreContact;
}): EmailMessage {
  const { contact } = input;
  const whatsappUrl = `https://wa.me/${contact.whatsapp.replace(/^\+/, "")}`;
  const heading = "Reset your password";
  const intro = `We got a request to reset the password for your ${STORE_NAME} account.`;
  const lasts = "The link works once, for 1 hour.";
  const ignore =
    "If you didn't ask for this, you can ignore this email — your password stays the same.";
  const e = escapeHtml;

  const html = `<!doctype html>
<html lang="en">
<body style="margin:0;padding:0;background:#f3f4f6;">
<div style="max-width:600px;margin:0 auto;padding:24px 16px;font-family:Arial,Helvetica,sans-serif;font-size:14px;color:#374151;">
  ${emailLogo(input.storeUrl)}
  <div style="background:#ffffff;border-radius:8px;padding:24px;">
    <h1 style="margin:0 0 8px;font-size:20px;color:#111827;">${e(heading)}</h1>
    <p style="margin:8px 0;line-height:1.6;">${e(intro)}</p>
    <p style="margin:24px 0;"><a href="${e(input.resetUrl)}" style="display:inline-block;padding:10px 18px;border-radius:6px;background:#5a75bd;color:#ffffff;font-weight:600;text-decoration:none;">Choose a new password</a></p>
    <p style="margin:8px 0;line-height:1.6;">${e(lasts)}</p>
    <p style="margin:8px 0;line-height:1.6;color:#6b7280;">${e(ignore)}</p>
  </div>
  <p style="margin:20px 0 0;line-height:1.6;">Need help? <a href="${e(whatsappUrl)}" style="color:#5a75bd;">WhatsApp us</a> or email <a href="mailto:${e(contact.email)}" style="color:#5a75bd;">${e(contact.email)}</a>.</p>
</div>
</body>
</html>
`;

  const text = [
    heading,
    "",
    intro,
    "",
    `Choose a new password: ${input.resetUrl}`,
    "",
    lasts,
    ignore,
    "",
    `Need help? WhatsApp ${whatsappUrl} or email ${contact.email}.`,
    "",
  ].join("\n");

  return {
    to: input.to,
    subject: `Reset your ${STORE_NAME} password`,
    html,
    text,
    kind: "PASSWORD_RESET",
  };
}
