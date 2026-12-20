import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { App } from "./App";
import { AuthProvider } from "./auth/AuthContext";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function mockFetchRoutes(routes: Record<string, () => Response>): void {
  vi.stubGlobal(
    "fetch",
    vi.fn((input: RequestInfo | URL) => {
      const url = typeof input === "string" ? input : input.toString();
      for (const [path, handler] of Object.entries(routes)) {
        if (url.includes(path)) return Promise.resolve(handler());
      }
      throw new Error(`Unhandled request in test: ${url}`);
    }),
  );
}

function renderApp() {
  return render(
    <AuthProvider>
      <App />
    </AuthProvider>,
  );
}

const ADMIN_USER = { id: "1", email: "admin@example.com", role: "ADMIN", createdAt: "now" };
const CUSTOMER_USER = {
  id: "2",
  email: "customer@example.com",
  role: "CUSTOMER",
  createdAt: "now",
};

describe("App", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("shows a login form when signed out", async () => {
    mockFetchRoutes({
      "/auth/me": () =>
        jsonResponse({ error: { code: "UNAUTHORIZED", message: "No session" } }, 401),
    });

    renderApp();

    expect(await screen.findByRole("button", { name: "Log in" })).toBeInTheDocument();
  });

  it("shows the Kiranabar logo on the sign-in screen", async () => {
    mockFetchRoutes({
      "/auth/me": () =>
        jsonResponse({ error: { code: "UNAUTHORIZED", message: "No session" } }, 401),
    });

    renderApp();

    const heading = await screen.findByRole("heading", { name: "Kiranabar Admin" });
    expect(within(heading).getByRole("img", { name: "Kiranabar" })).toHaveAttribute(
      "src",
      "/kiranabar.svg",
    );
  });

  it("links to the slideshow from the sidebar", async () => {
    mockFetchRoutes({
      "/auth/me": () => jsonResponse({ data: { user: ADMIN_USER } }),
    });

    renderApp();

    const nav = await screen.findByRole("navigation", { name: "Main" });
    expect(within(nav).getByRole("link", { name: "Slideshow" })).toHaveAttribute("href", "/slides");
  });

  it("opens the reviews from the sidebar", async () => {
    mockFetchRoutes({
      "/auth/me": () => jsonResponse({ data: { user: ADMIN_USER } }),
      "/reviews": () => jsonResponse({ data: { items: [], total: 0, page: 1, pageSize: 20 } }),
    });

    renderApp();

    const nav = await screen.findByRole("navigation", { name: "Main" });
    const link = within(nav).getByRole("link", { name: "Reviews" });
    expect(link).toHaveAttribute("href", "/reviews");
    await userEvent.setup().click(link);
    expect(await screen.findByRole("heading", { name: "Reviews" })).toBeInTheDocument();
  });

  it("opens the checkout settings from the sidebar", async () => {
    mockFetchRoutes({
      "/auth/me": () => jsonResponse({ data: { user: ADMIN_USER } }),
      "/settings/checkout": () =>
        jsonResponse({
          data: { shippingFee: "0.00", freeShippingThreshold: null, cashOnDeliveryLimit: null },
        }),
    });

    renderApp();

    const nav = await screen.findByRole("navigation", { name: "Main" });
    const link = within(nav).getByRole("link", { name: "Settings" });
    expect(link).toHaveAttribute("href", "/settings");
    await userEvent.setup().click(link);
    expect(await screen.findByRole("heading", { name: "Delivery & payment" })).toBeInTheDocument();
  });

  it("moves between the settings pages with tabs", async () => {
    mockFetchRoutes({
      "/auth/me": () => jsonResponse({ data: { user: ADMIN_USER } }),
      "/settings/checkout": () =>
        jsonResponse({
          data: { shippingFee: "0.00", freeShippingThreshold: null, cashOnDeliveryLimit: null },
        }),
      "/settings/emails": () => jsonResponse({ data: [] }),
      "/settings/contact": () =>
        jsonResponse({
          data: {
            phone: "+923344695252",
            whatsapp: "+923344695252",
            email: "kiranabarofficial@gmail.com",
            location: "Islamabad, Pakistan",
            hours: "Monday to Saturday",
          },
        }),
    });

    renderApp();

    const nav = await screen.findByRole("navigation", { name: "Main" });
    await userEvent.setup().click(within(nav).getByRole("link", { name: "Settings" }));
    const tabs = await screen.findByRole("navigation", { name: "Settings" });
    expect(
      within(tabs)
        .getAllByRole("link")
        .map((link) => [link.textContent, link.getAttribute("href")]),
    ).toEqual([
      ["Delivery & payment", "/settings"],
      ["Customer emails", "/settings/emails"],
      ["Contact details", "/settings/contact"],
    ]);
    await userEvent.setup().click(within(tabs).getByRole("link", { name: "Customer emails" }));
    expect(await screen.findByRole("heading", { name: "Customer emails" })).toBeInTheDocument();
    await userEvent.setup().click(within(tabs).getByRole("link", { name: "Contact details" }));
    expect(await screen.findByRole("heading", { name: "Contact details" })).toBeInTheDocument();
  });

  it("leads back to the dashboard from anywhere: first in the sidebar, and the logo", async () => {
    mockFetchRoutes({
      "/auth/me": () => jsonResponse({ data: { user: ADMIN_USER } }),
      "/dashboard": () => jsonResponse({ error: { code: "X", message: "Not needed here" } }, 500),
      "/products": () => jsonResponse({ data: { items: [], total: 0, page: 1, pageSize: 20 } }),
      "/collections": () => jsonResponse({ data: { items: [], total: 0, page: 1, pageSize: 100 } }),
    });
    window.history.pushState({}, "", "/");
    renderApp();
    const user = userEvent.setup();

    const nav = await screen.findByRole("navigation", { name: "Main" });
    const dashboard = within(nav).getAllByRole("link")[0]!;
    expect(dashboard).toHaveTextContent("Dashboard");
    expect(dashboard).toHaveAttribute("href", "/");
    expect(dashboard).toHaveAttribute("aria-current", "page");

    // Elsewhere, Dashboard isn't marked as the current page.
    await user.click(within(nav).getByRole("link", { name: "Products" }));
    await screen.findByRole("heading", { name: "Products" });
    expect(within(nav).getByRole("link", { name: "Dashboard" })).not.toHaveAttribute(
      "aria-current",
    );

    // The logo goes home too.
    const logo = screen.getByRole("link", { name: "Kiranabar — dashboard" });
    expect(logo).toHaveAttribute("href", "/");
    await user.click(logo);
    expect(await screen.findByRole("heading", { name: "Dashboard" })).toBeInTheDocument();
  });

  it("shows the Kiranabar logo in the signed-in sidebar", async () => {
    mockFetchRoutes({
      "/auth/me": () => jsonResponse({ data: { user: ADMIN_USER } }),
    });

    renderApp();

    await screen.findByRole("button", { name: /admin@example.com/ });
    expect(screen.getByRole("img", { name: "Kiranabar" })).toHaveAttribute("src", "/kiranabar.svg");
  });

  it("logs in as staff and shows the admin dashboard", async () => {
    mockFetchRoutes({
      "/auth/me": () =>
        jsonResponse({ error: { code: "UNAUTHORIZED", message: "No session" } }, 401),
      "/auth/login": () => jsonResponse({ data: { user: ADMIN_USER } }),
    });

    renderApp();
    const user = userEvent.setup();

    await screen.findByRole("button", { name: "Log in" });
    await user.type(screen.getByLabelText(/^Email/), "admin@example.com");
    await user.type(screen.getByLabelText(/^Password/), "password123");
    await user.click(screen.getByRole("button", { name: "Log in" }));

    expect(await screen.findByRole("button", { name: /admin@example.com/ })).toBeInTheDocument();
  });

  it("denies dashboard access to a non-staff role, while still identifying who they are", async () => {
    mockFetchRoutes({
      "/auth/me": () => jsonResponse({ data: { user: CUSTOMER_USER } }),
    });

    renderApp();

    expect(await screen.findByRole("alert")).toHaveTextContent("does not have staff access");
  });

  it("silently refreshes an expired access token instead of showing the login form", async () => {
    let meCalls = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn((input: RequestInfo | URL) => {
        const url = typeof input === "string" ? input : input.toString();

        if (url.includes("/auth/refresh")) {
          return Promise.resolve(jsonResponse({ data: { user: ADMIN_USER } }));
        }
        if (url.includes("/auth/me")) {
          meCalls += 1;
          return Promise.resolve(
            meCalls === 1
              ? jsonResponse({ error: { code: "UNAUTHORIZED", message: "Expired" } }, 401)
              : jsonResponse({ data: { user: ADMIN_USER } }),
          );
        }
        throw new Error(`Unhandled request in test: ${url}`);
      }),
    );

    renderApp();

    expect(await screen.findByRole("button", { name: /admin@example.com/ })).toBeInTheDocument();
    expect(meCalls).toBe(2);
  });

  // Signed out, the login form shows at whatever address you're on -- there's
  // no /login page. Signing in there (or opening a mistyped address) used to
  // match no page at all and leave the screen blank.
  it.each(["/login", "/no-such-page"])(
    "takes a signed-in user at %s to the dashboard instead of a blank page",
    async (path) => {
      mockFetchRoutes({ "/auth/me": () => jsonResponse({ data: { user: ADMIN_USER } }) });
      window.history.pushState({}, "", path);
      try {
        renderApp();

        expect(await screen.findByRole("heading", { name: "Dashboard" })).toBeInTheDocument();
        expect(window.location.pathname).toBe("/");
      } finally {
        window.history.pushState({}, "", "/");
      }
    },
  );

  it("logs out and returns to the login form", async () => {
    mockFetchRoutes({
      "/auth/me": () => jsonResponse({ data: { user: ADMIN_USER } }),
      "/auth/logout": () => jsonResponse({ data: { success: true } }),
    });

    renderApp();
    const user = userEvent.setup();

    // Log out is in the account menu.
    await user.click(await screen.findByRole("button", { name: /admin@example.com/ }));
    await user.click(screen.getByRole("menuitem", { name: "Log out" }));

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Log in" })).toBeInTheDocument();
    });
  });
});
