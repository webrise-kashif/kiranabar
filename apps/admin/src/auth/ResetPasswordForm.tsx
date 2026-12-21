import { passwordSchema } from "@kiranabar/validation";
import { useState, type FormEvent } from "react";
import { Button } from "../components/Button";
import { Field } from "../components/Field";
import { apiClient } from "../lib/api-client";
import { inputClass } from "../lib/ui";

/** Choosing a new password from the emailed link; then logging in with it. */
export function ResetPasswordForm({
  token,
  onLogIn,
  onNewLink,
}: {
  token: string;
  onLogIn: () => void;
  onNewLink: () => void;
}) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  /** The API turned the link down (expired or used): offer a new one. */
  const [linkFailed, setLinkFailed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setError(null);
    setLinkFailed(false);
    // The same rules as the API.
    const parsed = passwordSchema.safeParse(password);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Choose a longer password");
      return;
    }

    setSubmitting(true);
    try {
      await apiClient.post("/auth/reset-password", { token, password: parsed.data });
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
      setLinkFailed(true);
    } finally {
      setSubmitting(false);
    }
  }

  if (done) {
    return (
      <div className="flex flex-col gap-4">
        <p role="status" className="text-sm text-gray-700">
          Your password has been changed, and you've been logged out everywhere. Log in with your
          new password.
        </p>
        <Button type="button" onClick={onLogIn} className="w-full">
          Log in
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={(event) => void onSubmit(event)} noValidate className="flex flex-col gap-4">
      <h2 className="text-lg font-semibold text-gray-900">Choose a new password</h2>
      <Field label="New password" htmlFor="new-password" hint="At least 8 characters." required>
        <input
          id="new-password"
          type="password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          required
          autoComplete="new-password"
          className={inputClass}
        />
      </Field>
      <Button type="submit" disabled={submitting} className="w-full">
        Save new password
      </Button>
      {error && (
        <div role="alert" className="flex flex-col items-start gap-2 text-sm text-red-600">
          <p>{error}</p>
          {linkFailed && (
            <button
              type="button"
              onClick={onNewLink}
              className="font-medium text-primary hover:text-primary-dark"
            >
              Get a new link
            </button>
          )}
        </div>
      )}
    </form>
  );
}
