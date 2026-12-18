import type { CheckoutSettings } from "@kiranabar/types";
import { checkoutSettingsSchema } from "@kiranabar/validation";
import { useEffect, useState, type FormEvent } from "react";
import { Button } from "../components/Button";
import { Field } from "../components/Field";
import { MoneyInput } from "../components/MoneyInput";
import { PageHeader } from "../components/PageHeader";
import { inputClass } from "../lib/ui";
import { fetchCheckoutSettings, saveCheckoutSettings } from "./api";

type Key = keyof CheckoutSettings;
/** The amounts as typed (blank = off), and the auto-confirm switch. */
type TextKey = Exclude<Key, "autoConfirmTrusted">;
/** Amounts and the stock level as typed (blank amount = off), and the auto-confirm switch. */
type Form = Record<TextKey, string> & { autoConfirmTrusted: boolean };

const toForm = (settings: CheckoutSettings): Form => ({
  shippingFee: settings.shippingFee,
  freeShippingThreshold: settings.freeShippingThreshold ?? "",
  cashOnDeliveryLimit: settings.cashOnDeliveryLimit ?? "",
  autoConfirmTrusted: settings.autoConfirmTrusted,
  lowStockThreshold: String(settings.lowStockThreshold),
});

/** Store-wide delivery fee, free-delivery threshold and cash-on-delivery limit. */
export function CheckoutSettingsPage() {
  const [form, setForm] = useState<Form | null>(null);
  const [errors, setErrors] = useState<Partial<Record<Key, string>>>({});
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetchCheckoutSettings().then(
      (settings) => {
        if (!cancelled) setForm(toForm(settings));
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

    // The same schema the API validates with; blank optional amounts become null.
    const parsed = checkoutSettingsSchema.safeParse(form);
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
      setForm(toForm(await saveCheckoutSettings(parsed.data)));
      setSaved(true);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Failed to save settings");
    } finally {
      setSaving(false);
    }
  }

  const set = (key: TextKey) => (value: string) =>
    setForm((current) => current && { ...current, [key]: value });

  return (
    <>
      <PageHeader title="Delivery & payment" />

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
          <Field
            label="Delivery fee"
            htmlFor="shipping-fee"
            required
            hint="Charged on every order below the free-delivery amount. 0 for free delivery."
          >
            <MoneyInput id="shipping-fee" value={form.shippingFee} onChange={set("shippingFee")} />
            <FieldError message={errors.shippingFee} />
          </Field>

          <Field
            label="Free delivery from"
            htmlFor="free-shipping"
            hint="Orders with a subtotal of at least this ship free. Leave blank to always charge delivery."
          >
            <MoneyInput
              id="free-shipping"
              value={form.freeShippingThreshold}
              onChange={set("freeShippingThreshold")}
            />
            <FieldError message={errors.freeShippingThreshold} />
          </Field>

          <Field
            label="Cash-on-delivery limit"
            htmlFor="cod-limit"
            hint="Orders above this total can't be paid in cash on delivery. Leave blank for no limit."
          >
            <MoneyInput
              id="cod-limit"
              value={form.cashOnDeliveryLimit}
              onChange={set("cashOnDeliveryLimit")}
            />
            <FieldError message={errors.cashOnDeliveryLimit} />
          </Field>

          <Field label="Warn when stock falls to" htmlFor="low-stock" required>
            <input
              id="low-stock"
              type="number"
              min={1}
              max={1000}
              step={1}
              value={form.lowStockThreshold}
              onChange={(event) => set("lowStockThreshold")(event.target.value)}
              aria-describedby="low-stock-hint"
              className={`${inputClass} max-w-32`}
            />
            {/* Not Field's hint: the input names this one as its description. */}
            <p id="low-stock-hint" className="text-xs text-gray-500">
              The dashboard, the Products list and an email to staff flag anything on sale with this
              many or fewer left.
            </p>
            <FieldError message={errors.lowStockThreshold} />
          </Field>

          <div className="flex gap-3">
            <input
              id="auto-confirm"
              type="checkbox"
              checked={form.autoConfirmTrusted}
              onChange={(event) =>
                setForm(
                  (current) => current && { ...current, autoConfirmTrusted: event.target.checked },
                )
              }
              aria-describedby="auto-confirm-hint"
              className="mt-0.5 h-4 w-4 rounded border-gray-300 accent-primary"
            />
            <div>
              <label htmlFor="auto-confirm" className="text-sm font-medium text-gray-700">
                Confirm returning customers automatically
              </label>
              <p id="auto-confirm-hint" className="text-xs text-gray-500">
                No confirmation call for a mobile number with at least one delivered order and none
                refused or cancelled. Its orders are confirmed as soon as they're placed.
              </p>
            </div>
          </div>

          {saveError && (
            <p role="alert" className="text-sm text-red-600">
              {saveError}
            </p>
          )}
          {saved && (
            <p role="status" className="text-sm text-green-700">
              Settings saved.
            </p>
          )}

          <Button type="submit" disabled={saving}>
            {saving ? "Saving…" : "Save settings"}
          </Button>
        </form>
      )}
    </>
  );
}

function FieldError({ message }: { message?: string }) {
  return message ? <p className="text-xs text-red-600">{message}</p> : null;
}
