import type { Order, RefundMethod } from "@kiranabar/types";
import { refundSchema } from "@kiranabar/validation";
import { useState, type FormEvent } from "react";
import { Button } from "../components/Button";
import { MoneyInput } from "../components/MoneyInput";
import { inputClass } from "../lib/ui";
import { recordRefund } from "./api";

const METHOD_LABELS: Record<RefundMethod, string> = {
  BANK_TRANSFER: "Bank transfer",
  JAZZCASH: "JazzCash",
  EASYPAISA: "Easypaisa",
};

type Returned = Record<string, { checked: boolean; quantity: string }>;
type Errors = Partial<Record<"amount" | "method" | "reference" | "items", string>>;

/**
 * Money paid back on a delivered (so paid) order: the refunds so far, and
 * a form to record another -- the amount, how it was paid back, its
 * reference, and the items that came back (the API puts them back into
 * stock and emails the customer). The API checks the amount against
 * what's left; the form only helps.
 */
export function RefundsSection({
  order,
  onRefunded,
}: {
  order: Order;
  onRefunded: (order: Order) => void;
}) {
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<RefundMethod>("BANK_TRANSFER");
  const [reference, setReference] = useState("");
  const [returned, setReturned] = useState<Returned>({});
  const [errors, setErrors] = useState<Errors>({});
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const paid = order.status === "DELIVERED" && order.paymentStatus === "PAID";
  if (!paid && order.refunds.length === 0) return null;

  const money = (value: string) => `${value} ${order.currency}`;
  const left = (Number(order.total) - Number(order.refundedTotal)).toFixed(2);
  const canRefund = paid && Number(left) > 0;
  const canComeBack = order.items.filter((item) => item.quantity > item.returnedQuantity);
  const nameOf = (orderItemId: string) =>
    order.items.find((item) => item.id === orderItemId)?.productName ?? "Item";

  function reset() {
    setAmount("");
    setMethod("BANK_TRANSFER");
    setReference("");
    setReturned({});
    setErrors({});
    setSaveError(null);
  }

  async function handleSubmit(event: FormEvent): Promise<void> {
    event.preventDefault();
    setSaved(false);
    setSaveError(null);
    // The same rules the API checks.
    const parsed = refundSchema.safeParse({
      amount,
      method,
      reference,
      items: Object.entries(returned)
        .filter(([, line]) => line.checked)
        .map(([orderItemId, line]) => ({ orderItemId, quantity: Number(line.quantity) })),
    });
    if (!parsed.success) {
      const next: Errors = {};
      for (const issue of parsed.error.issues)
        next[issue.path[0] as keyof Errors] ??= issue.message;
      setErrors(next);
      return;
    }
    setErrors({});
    setSaving(true);
    try {
      onRefunded(await recordRefund(order.id, parsed.data));
      reset();
      setOpen(false);
      setSaved(true);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Failed to record the refund");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section
      aria-labelledby="refunds-heading"
      className="mb-6 rounded-lg border border-gray-200 bg-white p-6 shadow-sm"
    >
      <div className="flex items-start justify-between gap-4">
        <div>
          <h3 id="refunds-heading" className="font-semibold text-gray-900">
            Refunds
          </h3>
          <p className="mt-1 text-sm text-gray-600">
            {order.refunds.length === 0
              ? `Nothing refunded yet. Up to ${money(left)} can be refunded.`
              : `Refunded ${order.refundedTotal} of ${money(order.total)}.`}
          </p>
        </div>
        {canRefund && !open && (
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              setSaved(false);
              setOpen(true);
            }}
          >
            Record a refund
          </Button>
        )}
      </div>

      {saved && (
        <p role="status" className="mt-3 text-sm text-green-700">
          Refund recorded — the customer has been emailed.
        </p>
      )}

      {order.refunds.length > 0 && (
        <ul className="mt-4 divide-y divide-gray-100 border-t border-gray-100 text-sm">
          {order.refunds.map((refund) => (
            <li key={refund.id} className="flex flex-wrap items-baseline gap-x-4 gap-y-1 py-3">
              <span className="font-semibold text-gray-900">{money(refund.amount)}</span>
              <span className="text-gray-700">{METHOD_LABELS[refund.method]}</span>
              {refund.reference && <span className="text-gray-500">Ref: {refund.reference}</span>}
              <span className="text-gray-500">
                {new Date(refund.createdAt).toLocaleDateString()}
              </span>
              {refund.items.length > 0 && (
                <span className="w-full text-gray-500">
                  {refund.items
                    .map((item) => `${nameOf(item.orderItemId)} × ${item.quantity}`)
                    .join(", ")}{" "}
                  back in stock
                </span>
              )}
            </li>
          ))}
        </ul>
      )}

      {open && (
        <form
          noValidate
          onSubmit={(event) => void handleSubmit(event)}
          className="mt-5 space-y-4 border-t border-gray-100 pt-5"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1">
              <label htmlFor="refund-amount" className="text-sm font-medium text-gray-700">
                Amount <span className="font-normal text-gray-500">(up to {money(left)})</span>
              </label>
              <MoneyInput id="refund-amount" value={amount} onChange={setAmount} />
              {errors.amount && <p className="text-xs text-red-600">{errors.amount}</p>}
            </div>
            <div className="flex flex-col gap-1">
              <label htmlFor="refund-method" className="text-sm font-medium text-gray-700">
                Paid back by
              </label>
              <select
                id="refund-method"
                value={method}
                onChange={(event) => setMethod(event.target.value as RefundMethod)}
                className={inputClass}
              >
                {Object.entries(METHOD_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="refund-reference" className="text-sm font-medium text-gray-700">
              Transaction reference <span className="font-normal text-gray-500">(optional)</span>
            </label>
            <input
              id="refund-reference"
              type="text"
              value={reference}
              onChange={(event) => setReference(event.target.value)}
              className={inputClass}
            />
            {errors.reference && <p className="text-xs text-red-600">{errors.reference}</p>}
          </div>

          {canComeBack.length > 0 && (
            <fieldset>
              <legend className="text-sm font-medium text-gray-700">
                Items that came back{" "}
                <span className="font-normal text-gray-500">(put back into stock)</span>
              </legend>
              <ul className="mt-2 space-y-2">
                {canComeBack.map((item) => {
                  const line = returned[item.id] ?? { checked: false, quantity: "1" };
                  const max = item.quantity - item.returnedQuantity;
                  const set = (next: Partial<typeof line>) =>
                    setReturned({ ...returned, [item.id]: { ...line, ...next } });
                  return (
                    <li key={item.id} className="flex items-center gap-3 text-sm">
                      <input
                        id={`back-${item.id}`}
                        type="checkbox"
                        checked={line.checked}
                        onChange={(event) => set({ checked: event.target.checked })}
                        aria-label={`${item.productName} came back`}
                        className="h-4 w-4 rounded border-gray-300 accent-primary"
                      />
                      <label htmlFor={`back-${item.id}`} className="flex-1 text-gray-700">
                        {item.productName}{" "}
                        <span className="text-gray-500">({max} can come back)</span>
                      </label>
                      {line.checked && (
                        <input
                          type="number"
                          min={1}
                          max={max}
                          value={line.quantity}
                          onChange={(event) => set({ quantity: event.target.value })}
                          aria-label={`How many ${item.productName} came back`}
                          className={`${inputClass} w-20`}
                        />
                      )}
                    </li>
                  );
                })}
              </ul>
              {errors.items && <p className="mt-1 text-xs text-red-600">{errors.items}</p>}
            </fieldset>
          )}

          {saveError && (
            <p role="alert" className="text-sm text-red-600">
              {saveError}
            </p>
          )}
          <div className="flex gap-3">
            <Button type="submit" disabled={saving}>
              {saving ? "Saving…" : "Save refund"}
            </Button>
            <Button
              type="button"
              variant="secondary"
              disabled={saving}
              onClick={() => {
                reset();
                setOpen(false);
              }}
            >
              Cancel
            </Button>
          </div>
        </form>
      )}
    </section>
  );
}
