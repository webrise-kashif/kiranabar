/** How shoppers reach the store -- one place, used by the footer, contact page and policies. */
export const STORE_CONTACT = {
  /** International form, for tel: links. */
  phone: "+923344695252",
  phoneDisplay: "+92 334 4695252",
  /** Digits only, for wa.me links. */
  whatsapp: "923344695252",
  email: "kiranabarofficial@gmail.com",
  location: "Islamabad, Pakistan",
  hours: "Monday to Saturday, 7:00 AM – 5:00 PM",
} as const;

/** Days after receiving an order in which a return or exchange can be requested. */
export const RETURN_DAYS = 7;

/** Shown as "Last updated" on the policy pages; change it when their wording changes. */
export const POLICIES_UPDATED = "16 December 2026";

/** A WhatsApp chat with the store, optionally with a message typed in. */
export function whatsappUrl(message?: string): string {
  const base = `https://wa.me/${STORE_CONTACT.whatsapp}`;
  return message ? `${base}?text=${encodeURIComponent(message)}` : base;
}
