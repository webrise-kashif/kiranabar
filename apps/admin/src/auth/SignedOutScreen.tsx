import { useState } from "react";
import { Logo } from "../components/Logo";
import { ForgotPasswordForm } from "./ForgotPasswordForm";
import { LoginForm } from "./LoginForm";
import { ResetPasswordForm } from "./ResetPasswordForm";

type View = "login" | "forgot" | "reset";

/** The emailed link's token, when this is the page it opens (/reset-password?token=...). */
function resetToken(): string | null {
  if (window.location.pathname !== "/reset-password") return null;
  return new URLSearchParams(window.location.search).get("token") || null;
}

/**
 * Everything before signing in: log in, "forgot password?", and choosing a
 * new password from the emailed link. One card; the views swap in place.
 */
export function SignedOutScreen() {
  const [token] = useState(resetToken);
  const [view, setView] = useState<View>(token ? "reset" : "login");

  // Leaving the link's page: the token shouldn't stay in the address bar.
  function show(next: View) {
    if (window.location.pathname === "/reset-password") window.history.replaceState({}, "", "/");
    setView(next);
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-50 px-4">
      <div className="w-full max-w-sm rounded-lg border border-gray-200 bg-white p-8 shadow-sm">
        <h1 className="mb-6 flex flex-col items-center gap-2 text-sm font-medium text-gray-500">
          <Logo /> Admin
        </h1>
        {view === "login" && <LoginForm onForgotPassword={() => show("forgot")} />}
        {view === "forgot" && <ForgotPasswordForm onBack={() => show("login")} />}
        {view === "reset" && token && (
          <ResetPasswordForm
            token={token}
            onLogIn={() => show("login")}
            onNewLink={() => show("forgot")}
          />
        )}
      </div>
    </div>
  );
}
