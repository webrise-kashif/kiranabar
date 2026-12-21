import { forgotPasswordSchema } from "@kiranabar/validation";
import { useState, type FormEvent } from "react";
import { Button } from "../components/Button";
import { Field } from "../components/Field";
import { apiClient } from "../lib/api-client";
import { inputClass } from "../lib/ui";

/** Emails a link for choosing a new password (the API never says whether the account exists). */
export function ForgotPasswordForm({ onBack }: { onBack: () => void }) {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);

  async function onSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setError(null);
    const parsed = forgotPasswordSchema.safeParse({ email });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Enter a valid email address");
      return;
    }

    setSubmitting(true);
    try {
      await apiClient.post("/auth/forgot-password", parsed.data);
      setSentTo(parsed.data.email);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <h2 className="text-lg font-semibold text-gray-900">Forgot your password?</h2>
      {sentTo ? (
        <p role="status" className="text-sm text-gray-700">
          If there's an account with this email, {sentTo}, we've sent it a link to choose a new
          password. The link works for 1 hour.
        </p>
      ) : (
        <form onSubmit={(event) => void onSubmit(event)} noValidate className="flex flex-col gap-4">
          <p className="text-sm text-gray-500">
            Enter your email and we'll send you a link to choose a new one.
          </p>
          <Field label="Email" htmlFor="forgot-email" required>
            <input
              id="forgot-email"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
              autoComplete="email"
              className={inputClass}
            />
          </Field>
          <Button type="submit" disabled={submitting} className="w-full">
            Send reset link
          </Button>
          {error && (
            <p role="alert" className="text-sm text-red-600">
              {error}
            </p>
          )}
        </form>
      )}
      <Button variant="secondary" type="button" onClick={onBack} className="w-full">
        Back to log in
      </Button>
    </div>
  );
}
