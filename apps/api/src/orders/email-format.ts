import type { BillingAddress, ShippingAddress } from "@kiranabar/types";

// Shared by the order emails, so the customer's and the store's agree.

/** "+923001234567" -> "+92 300 1234567". */
export function formatPhone(phone: string): string {
  return /^\+923\d{9}$/.test(phone)
    ? `${phone.slice(0, 3)} ${phone.slice(3, 6)} ${phone.slice(6)}`
    : phone;
}

/** { color: "Red", size: "M" } -> "Color: Red · Size: M", as the store shows it. */
export function describeVariant(attributes: Record<string, string>): string {
  return Object.entries(attributes)
    .map(([key, value]) => `${key.charAt(0).toUpperCase()}${key.slice(1)}: ${value}`)
    .join(" · ");
}

export function addressLines(address: ShippingAddress | BillingAddress): string[] {
  return [
    address.recipientName,
    address.line1,
    address.line2,
    [`${address.city}, ${address.state}`, address.postalCode].filter(Boolean).join(" "),
    address.phone ? formatPhone(address.phone) : null,
  ].filter((line): line is string => Boolean(line));
}
