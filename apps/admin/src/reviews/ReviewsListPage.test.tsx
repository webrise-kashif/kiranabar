import type { AdminReview, PaginatedResult } from "@kiranabar/types";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { jsonResponse, mockFetchRoutes } from "../test/mock-fetch";
import { ReviewsListPage } from "./ReviewsListPage";

function review(overrides: Partial<AdminReview> = {}): AdminReview {
  return {
    id: "r1",
    productId: "p1",
    rating: 4,
    title: "Lovely",
    body: "Didn't tarnish.",
    authorName: "Jane D.",
    reply: null,
    repliedAt: null,
    createdAt: "2026-12-01T10:00:00.000Z",
    updatedAt: "2026-12-01T10:00:00.000Z",
    status: "VISIBLE",
    product: { id: "p1", name: "Gold Hoops", slug: "gold-hoops" },
    userEmail: "jane@example.com",
    ...overrides,
  };
}

const page = (items: AdminReview[]): { data: PaginatedResult<AdminReview> } => ({
  data: { items, total: items.length, page: 1, pageSize: 20 },
});

function renderPage() {
  return render(
    <MemoryRouter>
      <ReviewsListPage />
    </MemoryRouter>,
  );
}

/** The query string of every GET /reviews so far. */
function listQueries(): URLSearchParams[] {
  return vi
    .mocked(fetch)
    .mock.calls.map(([input, init]) => ({ url: String(input), method: init?.method ?? "GET" }))
    .filter(({ url, method }) => method === "GET" && url.split("?")[0]!.endsWith("/reviews"))
    .map(({ url }) => new URL(url, "http://x").searchParams);
}

/** The card for the review by `author` (the reviewer line also holds their email and date). */
const card = (author: string) =>
  screen
    .getByText(
      (_, element) => !!element?.textContent?.startsWith(`${author} (`) && element.tagName === "P",
    )
    .closest("article")!;

describe("ReviewsListPage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("shows each review with its product, stars, words, reviewer, and status", async () => {
    mockFetchRoutes({ "GET /reviews": () => jsonResponse(page([review()])) });

    renderPage();

    const item = within(await screen.findByRole("article"));
    expect(item.getByRole("link", { name: "Gold Hoops" })).toHaveAttribute("href", "/products/p1");
    expect(item.getByRole("img", { name: "Rated 4 out of 5" })).toBeInTheDocument();
    expect(item.getByText("Lovely")).toBeInTheDocument();
    expect(item.getByText("Didn't tarnish.")).toBeInTheDocument();
    expect(item.getByText(/Jane D\./)).toHaveTextContent("Jane D. (jane@example.com)");
    expect(item.getByText("Visible")).toBeInTheDocument();
  });

  it("filters by status and star rating, back on the first page", async () => {
    mockFetchRoutes({ "GET /reviews": () => jsonResponse(page([review()])) });
    renderPage();
    const user = userEvent.setup();
    await screen.findByRole("article");

    await user.selectOptions(screen.getByLabelText("Status"), "HIDDEN");
    await user.selectOptions(screen.getByLabelText("Rating"), "1");

    await vi.waitFor(() => {
      const last = listQueries().at(-1)!;
      expect(last.get("status")).toBe("HIDDEN");
      expect(last.get("rating")).toBe("1");
      expect(last.get("page")).toBe("1");
    });
  });

  it("hides a review from shoppers, and shows it again", async () => {
    const sent: unknown[] = [];
    let current = review();
    mockFetchRoutes({
      "GET /reviews": () => jsonResponse(page([current])),
      "PATCH /reviews/r1": (init) => {
        const body = JSON.parse(init?.body as string) as { status: "VISIBLE" | "HIDDEN" };
        sent.push(body);
        current = review({ status: body.status });
        return jsonResponse({ data: current });
      },
    });
    renderPage();
    const user = userEvent.setup();
    await screen.findByRole("article");

    await user.click(within(card("Jane D.")).getByRole("button", { name: "Hide" }));
    expect(await within(card("Jane D.")).findByText("Hidden")).toBeInTheDocument();
    await user.click(within(card("Jane D.")).getByRole("button", { name: "Show" }));
    expect(await within(card("Jane D.")).findByText("Visible")).toBeInTheDocument();

    expect(sent).toEqual([{ status: "HIDDEN" }, { status: "VISIBLE" }]);
  });

  it("replies publicly, and removes the reply", async () => {
    const sent: unknown[] = [];
    let current = review();
    mockFetchRoutes({
      "GET /reviews": () => jsonResponse(page([current])),
      "PATCH /reviews/r1": (init) => {
        const body = JSON.parse(init?.body as string) as { reply: string | null };
        sent.push(body);
        current = review({ reply: body.reply });
        return jsonResponse({ data: current });
      },
    });
    renderPage();
    const user = userEvent.setup();
    await screen.findByRole("article");

    await user.click(within(card("Jane D.")).getByRole("button", { name: "Reply" }));
    await user.type(within(card("Jane D.")).getByLabelText("Reply from the store"), "Thank you!");
    await user.click(within(card("Jane D.")).getByRole("button", { name: "Save reply" }));

    expect(await within(card("Jane D.")).findByText("Thank you!")).toBeInTheDocument();

    await user.click(within(card("Jane D.")).getByRole("button", { name: "Remove reply" }));
    await vi.waitFor(() =>
      expect(within(card("Jane D.")).queryByText("Thank you!")).not.toBeInTheDocument(),
    );
    expect(sent).toEqual([{ reply: "Thank you!" }, { reply: null }]);
  });

  it("deletes a review after confirming", async () => {
    let deleted = false;
    mockFetchRoutes({
      "GET /reviews": () => jsonResponse(page(deleted ? [] : [review()])),
      "DELETE /reviews/r1": () => {
        deleted = true;
        return jsonResponse({ data: { success: true } });
      },
    });
    vi.stubGlobal(
      "confirm",
      vi.fn(() => true),
    );
    renderPage();
    const user = userEvent.setup();
    await screen.findByRole("article");

    await user.click(within(card("Jane D.")).getByRole("button", { name: "Delete" }));

    expect(await screen.findByText("Review deleted.")).toBeInTheDocument();
    expect(screen.queryByRole("article")).not.toBeInTheDocument();
  });

  it("says when there's nothing to show", async () => {
    mockFetchRoutes({ "GET /reviews": () => jsonResponse(page([])) });

    renderPage();

    expect(await screen.findByText("No reviews found.")).toBeInTheDocument();
  });
});
