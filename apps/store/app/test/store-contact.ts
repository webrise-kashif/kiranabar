import type { StoreContact } from "@kiranabar/types";
import { expect } from "vitest";
import { jsonResponse } from "./mock-fetch";

/** Contact details staff saved in the admin -- all different from the store's originals. */
export const SAVED_CONTACT: StoreContact = {
  phone: "+923001112222",
  whatsapp: "+923009998888",
  email: "hello@kiranabar.pk",
  location: "Lahore, Pakistan",
  hours: "Every day, 9:00 AM – 9:00 PM",
};

/** The route serving them, to spread into mockFetchRoutes. */
export const STORE_CONTACT_ROUTE = {
  "/settings/contact": () => jsonResponse({ data: SAVED_CONTACT }),
};

type Field = "whatsapp" | "phone" | "email" | "hours" | "location";

/** The page shows the saved details it uses, and none of the originals. */
/** A mounted page, or a part of one. */
interface Shown {
  html(): string;
  text(): string;
  findAll(selector: string): { attributes(name: string): string | undefined }[];
}

export function expectSavedContact(wrapper: Shown, fields: Field[]) {
  const html = wrapper.html();
  const text = wrapper.text();
  const hrefs = wrapper.findAll("a").map((link) => link.attributes("href") ?? "");
  const show: Record<Field, () => void> = {
    whatsapp: () =>
      expect(hrefs.some((href) => href.startsWith("https://wa.me/923009998888"))).toBe(true),
    phone: () => {
      expect(hrefs).toContain("tel:+923001112222");
      expect(text).toContain("+92 300 1112222");
    },
    email: () => {
      expect(hrefs).toContain("mailto:hello@kiranabar.pk");
      expect(text).toContain("hello@kiranabar.pk");
    },
    hours: () => expect(text).toContain("Every day, 9:00 AM – 9:00 PM"),
    location: () => expect(text).toContain("Lahore, Pakistan"),
  };
  for (const field of fields) show[field]();
  expect(html).not.toContain("4695252");
  expect(html).not.toContain("kiranabarofficial");
  expect(text).not.toContain("Monday to Saturday");
}
