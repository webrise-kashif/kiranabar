import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { App } from "../App";
import { jsonResponse, mockFetchRoutes } from "../test/mock-fetch";
import { AuthProvider } from "./AuthContext";

const SIGNED_OUT = () =>
  jsonResponse({ error: { code: "UNAUTHORIZED", message: "No session" } }, 401);

/** Every body sent to `path`, parsed. */
function bodiesSentTo(path: string): unknown[] {
  const fetchMock = vi.mocked(fetch);
  return fetchMock.mock.calls
    .filter(([input]) => String(input).endsWith(path))
    .map(([, init]) => JSON.parse(String(init?.body)));
}

function renderAt(path: string) {
  window.history.pushState({}, "", path);
  return render(
    <AuthProvider>
      <App />
    </AuthProvider>,
  );
}

describe("Signed out: forgot password", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.history.pushState({}, "", "/");
  });

  it("asks for the email from the log in form, and sends the link", async () => {
    mockFetchRoutes({
      "GET /auth/me": SIGNED_OUT,
      "POST /auth/refresh": SIGNED_OUT,
      "POST /auth/forgot-password": () => jsonResponse({ data: { success: true } }),
    });
    renderAt("/");
    const user = userEvent.setup();

    await user.click(await screen.findByRole("button", { name: "Forgot password?" }));
    expect(screen.getByRole("heading", { name: "Forgot your password?" })).toBeInTheDocument();
    await user.type(screen.getByLabelText(/^Email/), "  Staff@Kiranabar.pk ");
    await user.click(screen.getByRole("button", { name: "Send reset link" }));

    expect(await screen.findByRole("status")).toHaveTextContent(
      "If there's an account with this email, staff@kiranabar.pk, we've sent it a link",
    );
    expect(bodiesSentTo("/auth/forgot-password")).toEqual([{ email: "staff@kiranabar.pk" }]);
  });

  it("goes back to log in", async () => {
    mockFetchRoutes({ "GET /auth/me": SIGNED_OUT, "POST /auth/refresh": SIGNED_OUT });
    renderAt("/");
    const user = userEvent.setup();

    await user.click(await screen.findByRole("button", { name: "Forgot password?" }));
    await user.click(screen.getByRole("button", { name: "Back to log in" }));

    expect(screen.getByRole("button", { name: "Log in" })).toBeInTheDocument();
  });

  it("checks the email before sending", async () => {
    mockFetchRoutes({ "GET /auth/me": SIGNED_OUT, "POST /auth/refresh": SIGNED_OUT });
    renderAt("/");
    const user = userEvent.setup();

    await user.click(await screen.findByRole("button", { name: "Forgot password?" }));
    await user.type(screen.getByLabelText(/^Email/), "staff");
    await user.click(screen.getByRole("button", { name: "Send reset link" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Enter a valid email address");
    expect(bodiesSentTo("/auth/forgot-password")).toEqual([]);
  });
});

describe("Signed out: choosing a new password from the emailed link", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.history.pushState({}, "", "/");
  });

  it("sets it with the link's token, then offers to log in", async () => {
    mockFetchRoutes({
      "GET /auth/me": SIGNED_OUT,
      "POST /auth/refresh": SIGNED_OUT,
      "POST /auth/reset-password": () => jsonResponse({ data: { success: true } }),
    });
    renderAt("/reset-password?token=abc123");
    const user = userEvent.setup();

    await user.type(await screen.findByLabelText(/^New password/), "a brand new password");
    await user.click(screen.getByRole("button", { name: "Save new password" }));

    expect(await screen.findByRole("status")).toHaveTextContent("Your password has been changed");
    expect(bodiesSentTo("/auth/reset-password")).toEqual([
      { token: "abc123", password: "a brand new password" },
    ]);

    await user.click(screen.getByRole("button", { name: "Log in" }));

    expect(window.location.pathname).toBe("/");
    expect(screen.getByLabelText(/^Password/)).toBeInTheDocument();
  });

  it("holds the password to the rules, sending nothing", async () => {
    mockFetchRoutes({ "GET /auth/me": SIGNED_OUT, "POST /auth/refresh": SIGNED_OUT });
    renderAt("/reset-password?token=abc123");
    const user = userEvent.setup();

    await user.type(await screen.findByLabelText(/^New password/), "short");
    await user.click(screen.getByRole("button", { name: "Save new password" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Password must be at least 8 characters",
    );
    expect(bodiesSentTo("/auth/reset-password")).toEqual([]);
  });

  it("shows why a link didn't work, with a way to get a new one", async () => {
    const message = "This reset link has expired or was already used. Ask for a new one.";
    mockFetchRoutes({
      "GET /auth/me": SIGNED_OUT,
      "POST /auth/refresh": SIGNED_OUT,
      "POST /auth/reset-password": () =>
        jsonResponse({ error: { code: "BAD_REQUEST", message } }, 400),
    });
    renderAt("/reset-password?token=abc123");
    const user = userEvent.setup();

    await user.type(await screen.findByLabelText(/^New password/), "a brand new password");
    await user.click(screen.getByRole("button", { name: "Save new password" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(message);
    await user.click(screen.getByRole("button", { name: "Get a new link" }));
    expect(screen.getByRole("heading", { name: "Forgot your password?" })).toBeInTheDocument();
  });
});
