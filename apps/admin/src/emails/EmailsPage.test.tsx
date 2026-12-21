import type { EmailLogEntry } from "@kiranabar/types";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { jsonResponse } from "../test/mock-fetch";
import { EmailsPage } from "./EmailsPage";

const entry = (overrides: Partial<EmailLogEntry>): EmailLogEntry => ({
  id: "e1",
  to: "ayesha@example.com",
  subject: "We've received your order #1A2B3C4D",
  kind: "ORDER_PLACED",
  orderId: "o1",
  status: "SENT",
  error: null,
  createdAt: "2026-12-20T10:00:00.000Z",
  ...overrides,
});

function mockLog(items: EmailLogEntry[]) {
  const queries: URLSearchParams[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn((input: RequestInfo | URL) => {
      queries.push(new URL(String(input)).searchParams);
      return Promise.resolve(
        jsonResponse({ data: { items, total: items.length, page: 1, pageSize: 20 } }),
      );
    }),
  );
  return queries;
}

function renderPage() {
  render(
    <MemoryRouter>
      <EmailsPage />
    </MemoryRouter>,
  );
}

describe("EmailsPage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("lists each email: who to, what, how it went, its order, and a preview", async () => {
    mockLog([
      entry({}),
      entry({
        id: "e2",
        to: "orders@kiranabar.pk",
        subject: "Running low: Gold Bangle — 2 left",
        kind: "LOW_STOCK",
        orderId: null,
        status: "FAILED",
        error: "Invalid login",
      }),
      entry({
        id: "e3",
        subject: "Your order #1A2B3C4D is on its way",
        kind: "ORDER_SHIPPED",
        status: "NOT_SENT",
      }),
    ]);

    renderPage();

    const row = async (subject: string) =>
      within((await screen.findByText(subject)).closest("tr") as HTMLElement);
    const confirmation = await row("We've received your order #1A2B3C4D");
    expect(confirmation.getByText("Order confirmation")).toBeInTheDocument();
    expect(confirmation.getByText("Sent")).toBeInTheDocument();
    expect(confirmation.getByRole("link", { name: "Order" })).toHaveAttribute("href", "/orders/o1");
    expect(confirmation.getByRole("link", { name: "Preview" })).toHaveAttribute(
      "href",
      "/emails/e1",
    );

    const failed = await row("Running low: Gold Bangle — 2 left");
    expect(failed.getByText("Low stock (to you)")).toBeInTheDocument();
    expect(failed.getByText("Failed")).toBeInTheDocument();
    expect(failed.getByText("Invalid login")).toBeInTheDocument();
    expect(failed.queryByRole("link", { name: "Order" })).toBeNull();

    expect(screen.getAllByText("Not sent").length).toBeGreaterThan(0);
  });

  it("names a password reset email", async () => {
    mockLog([
      entry({
        id: "e4",
        subject: "Reset your Kiranabar password",
        kind: "PASSWORD_RESET",
        orderId: null,
      }),
    ]);

    renderPage();

    const row = within(
      (await screen.findByText("Reset your Kiranabar password")).closest("tr") as HTMLElement,
    );
    expect(row.getByText("Password reset")).toBeInTheDocument();
  });

  it("narrows to the ones that failed", async () => {
    const queries = mockLog([entry({})]);
    renderPage();
    await screen.findByText("We've received your order #1A2B3C4D");

    await userEvent.selectOptions(screen.getByLabelText("Result"), "Failed");

    await waitFor(() => expect(queries.at(-1)?.get("status")).toBe("FAILED"));
  });

  it("shows an email saved to a file as such, and says it wasn't sent to anyone", async () => {
    mockLog([entry({ status: "SAVED" })]);

    renderPage();

    const row = within(
      (await screen.findByText("We've received your order #1A2B3C4D")).closest("tr") as HTMLElement,
    );
    expect(row.getByText("Saved to file")).toBeInTheDocument();
    expect(row.queryByText("Sent")).toBeNull();
    expect(
      screen.getByText(
        /Emails marked "Saved to file" were saved on the server for testing \(EMAIL_PROVIDER=log\), not sent to anyone/,
      ),
    ).toBeInTheDocument();
  });

  it("filters to the emails saved to a file", async () => {
    const queries = mockLog([entry({})]);
    renderPage();
    await screen.findByText("We've received your order #1A2B3C4D");

    await userEvent.selectOptions(screen.getByLabelText("Result"), "Saved to file");

    await waitFor(() => expect(queries.at(-1)?.get("status")).toBe("SAVED"));
  });

  it("says when email is switched off, so nothing is going out", async () => {
    mockLog([entry({ status: "NOT_SENT" })]);

    renderPage();

    expect(
      await screen.findByText(/Emails marked "Not sent" didn't go out because email isn't set up/),
    ).toBeInTheDocument();
  });
});
