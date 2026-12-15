import type { Slide } from "@kiranabar/types";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { jsonResponse, mockFetchRoutes } from "../test/mock-fetch";
import { SlidesListPage } from "./SlidesListPage";

const DAY = 24 * 60 * 60 * 1000;
const inDays = (days: number) => new Date(Date.now() + days * DAY).toISOString();

function slide(overrides: Partial<Slide> = {}): Slide {
  return {
    id: "s1",
    imageUrl: "http://localhost:7070/kiranabar-images/images/sale.jpg",
    mobileImageUrl: null,
    heading: "Winter sale",
    text: null,
    buttonLabel: null,
    buttonUrl: null,
    position: 0,
    isActive: true,
    startsAt: null,
    endsAt: null,
    createdAt: "2026-12-01T00:00:00.000Z",
    updatedAt: "2026-12-01T00:00:00.000Z",
    ...overrides,
  };
}

const SLIDES = [
  slide(),
  slide({ id: "s2", heading: "New rings", position: 1 }),
  slide({ id: "s3", heading: "Bracelets", position: 2 }),
];

function renderPage() {
  return render(
    <MemoryRouter>
      <SlidesListPage />
    </MemoryRouter>,
  );
}

const rowFor = (name: string) => screen.getByRole("link", { name }).closest("tr")!;

describe("SlidesListPage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("lists every slide in display order, each with its image and a link to edit it", async () => {
    mockFetchRoutes({ "GET /slides/all": () => jsonResponse({ data: SLIDES }) });

    renderPage();

    await screen.findByRole("link", { name: "Winter sale" });
    const rows = screen.getAllByRole("row").slice(1);
    expect(rows.map((row) => within(row).getAllByRole("link")[0]!.textContent)).toEqual([
      "Winter sale",
      "New rings",
      "Bracelets",
    ]);
    expect(screen.getByRole("link", { name: "Winter sale" })).toHaveAttribute("href", "/slides/s1");
    expect(within(rowFor("Winter sale")).getByRole("img")).toHaveAttribute(
      "src",
      SLIDES[0]!.imageUrl,
    );
    expect(screen.getByRole("link", { name: "New slide" })).toHaveAttribute("href", "/slides/new");
  });

  it("names an image-only slide so it can still be opened", async () => {
    mockFetchRoutes({
      "GET /slides/all": () => jsonResponse({ data: [slide({ heading: null })] }),
    });

    renderPage();

    expect(await screen.findByRole("link", { name: "Slide 1 (no heading)" })).toHaveAttribute(
      "href",
      "/slides/s1",
    );
  });

  it("says whether each slide is live, hidden, scheduled, or ended", async () => {
    mockFetchRoutes({
      "GET /slides/all": () =>
        jsonResponse({
          data: [
            slide({ heading: "Live one" }),
            slide({ id: "s2", heading: "Hidden one", isActive: false }),
            slide({ id: "s3", heading: "Scheduled one", startsAt: inDays(2) }),
            slide({ id: "s4", heading: "Ended one", startsAt: inDays(-3), endsAt: inDays(-1) }),
          ],
        }),
    });

    renderPage();

    await screen.findByRole("link", { name: "Live one" });
    expect(within(rowFor("Live one")).getByText("Live")).toBeInTheDocument();
    expect(within(rowFor("Hidden one")).getByText("Hidden")).toBeInTheDocument();
    expect(within(rowFor("Scheduled one")).getByText("Scheduled")).toBeInTheDocument();
    expect(within(rowFor("Ended one")).getByText("Ended")).toBeInTheDocument();
  });

  it("moves a slide up or down, saving the whole new order", async () => {
    let sent: unknown;
    mockFetchRoutes({
      "GET /slides/all": () => jsonResponse({ data: SLIDES }),
      "PUT /slides/order": (init) => {
        sent = JSON.parse(init?.body as string);
        return jsonResponse({ data: [SLIDES[1], SLIDES[0], SLIDES[2]] });
      },
    });

    renderPage();
    const user = userEvent.setup();
    await screen.findByRole("link", { name: "Winter sale" });

    expect(screen.getByRole("button", { name: "Move Winter sale up" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Move Bracelets down" })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "Move New rings up" }));

    expect(sent).toEqual({ ids: ["s2", "s1", "s3"] });
    await vi.waitFor(() => {
      const rows = screen.getAllByRole("row").slice(1);
      expect(within(rows[0]!).getAllByRole("link")[0]).toHaveTextContent("New rings");
    });
  });

  it("deletes a slide after confirming", async () => {
    let deleted = false;
    mockFetchRoutes({
      "GET /slides/all": () => jsonResponse({ data: deleted ? [SLIDES[1]] : SLIDES.slice(0, 2) }),
      "DELETE /slides/s1": () => {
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
    await screen.findByRole("link", { name: "Winter sale" });
    await user.click(within(rowFor("Winter sale")).getByRole("button", { name: "Delete" }));

    expect(await screen.findByText("Slide deleted.")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Winter sale" })).not.toBeInTheDocument();
  });

  it("explains what to do when there are no slides yet", async () => {
    mockFetchRoutes({ "GET /slides/all": () => jsonResponse({ data: [] }) });

    renderPage();

    expect(
      await screen.findByText(/No slides yet\. The store shows its standard banner/),
    ).toBeInTheDocument();
  });
});
