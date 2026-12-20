import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { jsonResponse, mockFetchRoutes } from "../test/mock-fetch";
import { EmailPreviewPage } from "./EmailPreviewPage";

describe("EmailPreviewPage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("shows the email as it was sent, in a locked-down frame, with its details", async () => {
    mockFetchRoutes({
      "GET /emails/e1": () =>
        jsonResponse({
          data: {
            id: "e1",
            to: "ayesha@example.com",
            subject: "We've received your order #1A2B3C4D",
            kind: "ORDER_PLACED",
            orderId: "o1",
            status: "SENT",
            error: null,
            createdAt: "2026-12-20T10:00:00.000Z",
            html: "<p>Thank you, Ayesha</p>",
            text: "Thank you, Ayesha",
          },
        }),
    });

    render(
      <MemoryRouter initialEntries={["/emails/e1"]}>
        <Routes>
          <Route path="/emails/:id" element={<EmailPreviewPage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(
      await screen.findByRole("heading", { name: "We've received your order #1A2B3C4D" }),
    ).toBeInTheDocument();
    expect(screen.getByText("ayesha@example.com")).toBeInTheDocument();
    expect(screen.getByText("Order confirmation")).toBeInTheDocument();
    const frame = screen.getByTitle("Email preview");
    // No scripts, no forms, nothing from the email can reach the admin.
    expect(frame).toHaveAttribute("sandbox", "");
    expect(frame).toHaveAttribute("srcdoc", "<p>Thank you, Ayesha</p>");
    expect(screen.getByRole("link", { name: "Back to emails" })).toHaveAttribute("href", "/emails");
  });
});
