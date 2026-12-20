import type { StoreContact } from "@kiranabar/types";
import { storeContactSchema } from "@kiranabar/validation";
import { useEffect, useState, type FormEvent } from "react";
import { Button } from "../components/Button";
import { Field } from "../components/Field";
import { PageHeader } from "../components/PageHeader";
import { inputClass } from "../lib/ui";
import { fetchStoreContact, saveStoreContact } from "./api";

type Key = keyof StoreContact;

const FIELDS: { key: Key; id: string; label: string; type: string; hint: string }[] = [
  {
    key: "phone",
    id: "contact-phone",
    label: "Phone",
    type: "tel",
    hint: "A Pakistani mobile number, for calls.",
  },
  {
    key: "whatsapp",
    id: "contact-whatsapp",
    label: "WhatsApp number",
    type: "tel",
    hint: "Every “WhatsApp us” link opens a chat with this number.",
  },
  {
    key: "email",
    id: "contact-email",
    label: "Email",
    type: "email",
    hint: "Where shoppers write to.",
  },
  {
    key: "location",
    id: "contact-location",
    label: "Location",
    type: "text",
    hint: "Town first, e.g. Islamabad, Pakistan.",
  },
  {
    key: "hours",
    id: "contact-hours",
    label: "Opening hours",
    type: "text",
    hint: "When someone answers, e.g. Monday to Saturday, 7:00 AM – 5:00 PM.",
  },
];

/** How shoppers reach the store: shown across the store and in every email. */
export function ContactDetailsPage() {
  const [form, setForm] = useState<StoreContact | null>(null);
  const [errors, setErrors] = useState<Partial<Record<Key, string>>>({});
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetchStoreContact().then(
      (contact) => {
        if (!cancelled) setForm(contact);
      },
      (err: unknown) => {
        if (!cancelled) setLoadError(err instanceof Error ? err.message : "Failed to load");
      },
    );
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleSubmit(event: FormEvent): Promise<void> {
    event.preventDefault();
    if (!form) return;
    setSaved(false);
    setSaveError(null);

    // The same rules the API checks; numbers come out as +92XXXXXXXXXX.
    const parsed = storeContactSchema.safeParse(form);
    if (!parsed.success) {
      const next: Partial<Record<Key, string>> = {};
      for (const issue of parsed.error.issues) {
        next[issue.path[0] as Key] ??= issue.message;
      }
      setErrors(next);
      return;
    }
    setErrors({});

    setSaving(true);
    try {
      setForm(await saveStoreContact(parsed.data));
      setSaved(true);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Failed to save contact details");
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <PageHeader title="Contact details" />
      <p className="mb-5 max-w-lg text-sm text-gray-600">
        How shoppers reach you: shown in the store&apos;s footer, the Contact page, the policies and
        every email.
      </p>

      {loadError && (
        <p role="alert" className="text-sm text-red-600">
          {loadError}
        </p>
      )}
      {!form && !loadError && <p className="text-sm text-gray-500">Loading…</p>}

      {form && (
        <form
          noValidate
          onSubmit={(event) => void handleSubmit(event)}
          className="max-w-lg space-y-5 rounded-lg border border-gray-200 bg-white p-6 shadow-sm"
        >
          {FIELDS.map((field) => (
            <Field
              key={field.key}
              label={field.label}
              htmlFor={field.id}
              required
              hint={field.hint}
            >
              <input
                id={field.id}
                type={field.type}
                value={form[field.key]}
                onChange={(event) =>
                  setForm((current) => current && { ...current, [field.key]: event.target.value })
                }
                className={inputClass}
              />
              {errors[field.key] && <p className="text-xs text-red-600">{errors[field.key]}</p>}
            </Field>
          ))}

          {saveError && (
            <p role="alert" className="text-sm text-red-600">
              {saveError}
            </p>
          )}
          {saved && (
            <p role="status" className="text-sm text-green-700">
              Saved. The store and new emails use them now.
            </p>
          )}

          <Button type="submit" disabled={saving}>
            {saving ? "Saving…" : "Save contact details"}
          </Button>
        </form>
      )}
    </>
  );
}
