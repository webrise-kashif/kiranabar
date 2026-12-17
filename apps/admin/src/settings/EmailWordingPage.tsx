import type { EmailKind, EmailWording, EmailWordingSetting } from "@kiranabar/types";
import { emailWordingSchema } from "@kiranabar/validation";
import { useEffect, useState, type FormEvent } from "react";
import { Button } from "../components/Button";
import { PageHeader } from "../components/PageHeader";
import { inputClass } from "../lib/ui";
import { fetchEmailWording, resetEmailWording, saveEmailWording } from "./api";

/** What each email is called here, and when the customer gets it. */
const EMAILS: Record<EmailKind, { name: string; when: string }> = {
  ORDER_PLACED: { name: "Order confirmation", when: "Sent as soon as a customer places an order." },
  ORDER_CONFIRMED: { name: "Order confirmed", when: "Sent when you confirm an order." },
  ORDER_SHIPPED: { name: "Order shipped", when: "Sent when you mark an order shipped." },
  ORDER_DELIVERED: { name: "Order delivered", when: "Sent when you mark an order delivered." },
  ORDER_CANCELLED: {
    name: "Order cancelled",
    when: "Sent when an order is cancelled, by you or the customer.",
  },
  REVIEW_REMINDER: {
    name: "Review reminder",
    when: "Sent a few days after delivery to customers with an account.",
  },
  REFUND_SENT: { name: "Refund sent", when: "Sent when you record a refund on an order." },
};

/** How a subject reads for a sample customer. */
const SAMPLE = { order: "#1A2B3C4D", name: "Ayesha Khan" };
const preview = (text: string) =>
  text.replaceAll("{order}", SAMPLE.order).replaceAll("{name}", SAMPLE.name);

/** The wording of each email customers get; the order's details are added automatically. */
export function EmailWordingPage() {
  const [emails, setEmails] = useState<EmailWordingSetting[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchEmailWording().then(
      (list) => {
        if (!cancelled) setEmails(list);
      },
      (err: unknown) => {
        if (!cancelled) setLoadError(err instanceof Error ? err.message : "Failed to load");
      },
    );
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <>
      <PageHeader title="Customer emails" />
      <p className="mb-6 max-w-2xl text-sm text-gray-600">
        Change what your emails to customers say. Use {"{order}"} for the order number and{" "}
        {"{name}"} for the customer's name — they're filled in for each customer. The order's items,
        total, address, buttons and your contact details are added automatically. Leave a blank line
        in a message to start a new paragraph.
      </p>

      {loadError && (
        <p role="alert" className="text-sm text-red-600">
          {loadError}
        </p>
      )}
      {!emails && !loadError && <p className="text-sm text-gray-500">Loading…</p>}

      <div className="max-w-2xl space-y-6">
        {emails?.map((email) => (
          <EmailCard key={email.kind} email={email} />
        ))}
      </div>
    </>
  );
}

type Part = keyof EmailWording;

function EmailCard({ email }: { email: EmailWordingSetting }) {
  const { name, when } = EMAILS[email.kind];
  const [current, setCurrent] = useState(email);
  const [form, setForm] = useState<EmailWording>(email);
  const [errors, setErrors] = useState<Partial<Record<Part, string>>>({});
  const [status, setStatus] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const id = (part: Part) => `${email.kind}-${part}`;

  function show(next: EmailWordingSetting, message: string) {
    setCurrent(next);
    setForm({ subject: next.subject, heading: next.heading, message: next.message });
    setStatus(message);
  }

  async function run(action: () => Promise<EmailWordingSetting>, message: string, failed: string) {
    setBusy(true);
    setActionError(null);
    try {
      show(await action(), message);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : failed);
    } finally {
      setBusy(false);
    }
  }

  async function handleSave(event: FormEvent): Promise<void> {
    event.preventDefault();
    setStatus(null);
    // The same rules the API checks: no unknown placeholders, one-line subject.
    const parsed = emailWordingSchema.safeParse(form);
    if (!parsed.success) {
      const next: Partial<Record<Part, string>> = {};
      for (const issue of parsed.error.issues) next[issue.path[0] as Part] ??= issue.message;
      setErrors(next);
      return;
    }
    setErrors({});
    await run(() => saveEmailWording(email.kind, parsed.data), "Saved.", "Failed to save");
  }

  async function handleReset(): Promise<void> {
    if (!window.confirm(`Put the "${name}" email back to its default wording?`)) return;
    setStatus(null);
    setErrors({});
    await run(
      () => resetEmailWording(email.kind),
      "Back to the default wording.",
      "Failed to reset",
    );
  }

  const field = (part: Part, label: string, multiline = false) => (
    <div className="flex flex-col gap-1">
      <label htmlFor={id(part)} className="text-sm font-medium text-gray-700">
        {label}
      </label>
      {multiline ? (
        <textarea
          id={id(part)}
          rows={4}
          value={form[part]}
          onChange={(event) => setForm({ ...form, [part]: event.target.value })}
          aria-invalid={errors[part] ? true : undefined}
          className={inputClass}
        />
      ) : (
        <input
          id={id(part)}
          type="text"
          value={form[part]}
          onChange={(event) => setForm({ ...form, [part]: event.target.value })}
          aria-invalid={errors[part] ? true : undefined}
          className={inputClass}
        />
      )}
      {errors[part] && <p className="text-xs text-red-600">{errors[part]}</p>}
    </div>
  );

  return (
    <section
      aria-labelledby={`${email.kind}-name`}
      className="rounded-lg border border-gray-200 bg-white p-6 shadow-sm"
    >
      <div className="flex items-start justify-between gap-4">
        <div>
          <h3 id={`${email.kind}-name`} className="font-semibold text-gray-900">
            {name}
          </h3>
          <p className="mt-0.5 text-sm text-gray-500">{when}</p>
        </div>
        <span
          className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium ${
            current.isDefault ? "bg-gray-100 text-gray-600" : "bg-primary/10 text-primary"
          }`}
        >
          {current.isDefault ? "Default" : "Customised"}
        </span>
      </div>

      <form noValidate onSubmit={(event) => void handleSave(event)} className="mt-5 space-y-4">
        {field("subject", "Subject")}
        <p className="-mt-2 text-xs text-gray-500">
          Preview: <span className="text-gray-700">{preview(form.subject)}</span>
        </p>
        {field("heading", "Heading")}
        {field("message", "Message", true)}

        {actionError && (
          <p role="alert" className="text-sm text-red-600">
            {actionError}
          </p>
        )}
        {status && (
          <p role="status" className="text-sm text-green-700">
            {status}
          </p>
        )}

        <div className="flex items-center gap-3">
          <Button type="submit" disabled={busy}>
            Save
          </Button>
          {!current.isDefault && (
            <Button
              type="button"
              variant="secondary"
              disabled={busy}
              onClick={() => void handleReset()}
            >
              Reset to default
            </Button>
          )}
        </div>
      </form>
    </section>
  );
}
