import { escapeHtml } from "./escape-html";

/** The store's name, in every email. */
export const STORE_NAME = "Kiranabar";

/**
 * The top of every customer email: the logo, linking to the store. The image
 * is the store's `public/email-logo.png` (220×28, shown at half size for
 * sharp screens); its alt text is the name, for mail apps that hide images.
 */
export function emailLogo(storeUrl: string): string {
  const home = escapeHtml(`${storeUrl}/`);
  const src = escapeHtml(`${storeUrl}/email-logo.png`);
  return `<a href="${home}" style="display:inline-block;margin:0 0 16px;"><img src="${src}" width="110" height="14" alt="${escapeHtml(STORE_NAME)}" style="display:block;border:0;font-size:16px;font-weight:700;color:#5a75bd;"></a>`;
}

/**
 * The contact details the store started with -- the database's defaults
 * for StoreContact (staff change them in the admin) -- for tests and for
 * the config's default notification address.
 */
export const DEFAULT_STORE_CONTACT = {
  phone: "+923344695252",
  whatsapp: "+923344695252",
  email: "kiranabarofficial@gmail.com",
  location: "Islamabad, Pakistan",
  hours: "Monday to Saturday, 7:00 AM – 5:00 PM",
};
