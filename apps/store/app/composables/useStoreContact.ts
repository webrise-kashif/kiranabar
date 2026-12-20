import type { StoreContact } from "@kiranabar/types";

/** The details the store started with, shown if the saved ones can't be loaded. */
const FALLBACK: StoreContact = {
  phone: "+923344695252",
  whatsapp: "+923344695252",
  email: "kiranabarofficial@gmail.com",
  location: "Islamabad, Pakistan",
  hours: "Monday to Saturday, 7:00 AM – 5:00 PM",
};

/** "+923344695252" -> "+92 334 4695252". */
function formatPhone(phone: string): string {
  return /^\+923\d{9}$/.test(phone)
    ? `${phone.slice(0, 3)} ${phone.slice(3, 6)} ${phone.slice(6)}`
    : phone;
}

/**
 * How shoppers reach the store, as staff saved them in the admin --
 * loaded once (shared by the footer and every page that shows them).
 */
export function useStoreContact() {
  const apiClient = useApiClient();
  const { data } = useAsyncData(
    "store-contact",
    () => apiClient.get<StoreContact>("/settings/contact").catch(() => FALLBACK),
    { default: () => FALLBACK },
  );

  const contact = computed(() => {
    const saved = data.value ?? FALLBACK;
    return {
      ...saved,
      /** For showing; `phone` stays in international form for tel: links. */
      phoneDisplay: formatPhone(saved.phone),
      /** Digits only, for wa.me links. */
      whatsapp: saved.whatsapp.replace(/^\+/, ""),
    };
  });

  /** A WhatsApp chat with the store, optionally with a message typed in. */
  function whatsappUrl(message?: string): string {
    const base = `https://wa.me/${contact.value.whatsapp}`;
    return message ? `${base}?text=${encodeURIComponent(message)}` : base;
  }

  return { contact, whatsappUrl };
}
