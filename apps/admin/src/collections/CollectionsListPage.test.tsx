import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { jsonResponse, mockFetchRoutes } from "../test/mock-fetch";
import { CollectionsListPage } from "./CollectionsListPage";

const COLLECTION = {
  id: "c1",
  name: "Shirts",
  slug: "shirts",
  description: null,
  status: "ACTIVE",
  parentId: null,
  imageUrl: null,
};

const ARCHIVED_COLLECTION = { ...COLLECTION, status: "ARCHIVED" };

function renderPage() {
  return render(
    <MemoryRouter>
      <CollectionsListPage />
    </MemoryRouter>,
  );
}

describe("CollectionsListPage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("renders the fetched collections", async () => {
    mockFetchRoutes({
      "GET /collections": () =>
        jsonResponse({ data: { items: [COLLECTION], total: 1, page: 1, pageSize: 20 } }),
    });

    renderPage();

    expect(await screen.findByText("Shirts")).toBeInTheDocument();
    expect(screen.getByText("shirts")).toBeInTheDocument();
  });

  it("shows each collection's image in an Image column", async () => {
    const imageUrl = "http://localhost:7070/kiranabar-images/images/rings.jpg";
    mockFetchRoutes({
      "GET /collections": () =>
        jsonResponse({
          data: {
            items: [
              { ...COLLECTION, id: "c2", name: "Rings", slug: "rings", imageUrl },
              COLLECTION,
            ],
            total: 2,
            page: 1,
            pageSize: 20,
          },
        }),
    });

    renderPage();

    expect(await screen.findByRole("columnheader", { name: "Image" })).toBeInTheDocument();
    const [, ringsRow, shirtsRow] = screen.getAllByRole("row");
    expect(within(ringsRow!).getByRole("img", { name: "Rings" })).toHaveAttribute("src", imageUrl);
    expect(within(shirtsRow!).queryByRole("img")).not.toBeInTheDocument();
    expect(within(shirtsRow!).getByText("No image")).toBeInTheDocument();
  });

  it("uses small buttons for each row's Archive and Delete", async () => {
    mockFetchRoutes({
      "GET /collections": () =>
        jsonResponse({
          data: {
            items: [COLLECTION, { ...ARCHIVED_COLLECTION, id: "c2", name: "Old", slug: "old" }],
            total: 2,
            page: 1,
            pageSize: 20,
          },
        }),
    });

    renderPage();

    await screen.findByText("Shirts");
    expect(screen.getByRole("button", { name: "Archive" })).toHaveClass("text-xs");
    expect(screen.getByRole("button", { name: "Delete" })).toHaveClass("text-xs");
  });

  it("shows a flash message passed via router state after a redirect", async () => {
    mockFetchRoutes({
      "GET /collections": () =>
        jsonResponse({ data: { items: [], total: 0, page: 1, pageSize: 20 } }),
    });

    render(
      <MemoryRouter
        initialEntries={[
          { pathname: "/collections", state: { message: 'Collection "Shirts" created.' } },
        ]}
      >
        <CollectionsListPage />
      </MemoryRouter>,
    );

    expect(await screen.findByText('Collection "Shirts" created.')).toBeInTheDocument();
  });

  it("archives a collection, refetches, and shows a success toast", async () => {
    mockFetchRoutes({
      "GET /collections": () =>
        jsonResponse({ data: { items: [COLLECTION], total: 1, page: 1, pageSize: 20 } }),
      "DELETE /collections/c1": () => jsonResponse({ data: ARCHIVED_COLLECTION }),
    });

    renderPage();
    const user = userEvent.setup();

    await screen.findByText("Shirts");
    await user.click(screen.getByRole("button", { name: "Archive" }));

    await waitFor(() => {
      const fetchMock = vi.mocked(fetch);
      expect(
        fetchMock.mock.calls.some(
          ([, init]) => (init as RequestInit | undefined)?.method === "DELETE",
        ),
      ).toBe(true);
    });

    expect(await screen.findByText('Collection "Shirts" archived.')).toBeInTheDocument();
  });

  it("only offers Delete for an already-archived collection, not an active one", async () => {
    mockFetchRoutes({
      "GET /collections": () =>
        jsonResponse({ data: { items: [COLLECTION], total: 1, page: 1, pageSize: 20 } }),
    });

    renderPage();

    await screen.findByText("Shirts");
    expect(screen.getByRole("button", { name: "Archive" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Delete" })).not.toBeInTheDocument();
  });

  it("asks for confirmation and permanently deletes an archived collection", async () => {
    const confirmSpy = vi.spyOn(window, "confirm").mockReturnValue(true);
    mockFetchRoutes({
      "GET /collections": () =>
        jsonResponse({ data: { items: [ARCHIVED_COLLECTION], total: 1, page: 1, pageSize: 20 } }),
      "DELETE /collections/c1/permanent": () => jsonResponse({ data: { success: true } }),
    });

    renderPage();
    const user = userEvent.setup();

    await screen.findByText("Shirts");
    await user.click(screen.getByRole("button", { name: "Delete" }));

    expect(confirmSpy).toHaveBeenCalled();
    await waitFor(() => {
      const fetchMock = vi.mocked(fetch);
      expect(
        fetchMock.mock.calls.some(([url]) => (url as string).toString().includes("/permanent")),
      ).toBe(true);
    });

    expect(await screen.findByText('Collection "Shirts" deleted.')).toBeInTheDocument();
    confirmSpy.mockRestore();
  });

  it("does not delete when the confirmation is declined", async () => {
    const confirmSpy = vi.spyOn(window, "confirm").mockReturnValue(false);
    mockFetchRoutes({
      "GET /collections": () =>
        jsonResponse({ data: { items: [ARCHIVED_COLLECTION], total: 1, page: 1, pageSize: 20 } }),
    });

    renderPage();
    const user = userEvent.setup();

    await screen.findByText("Shirts");
    await user.click(screen.getByRole("button", { name: "Delete" }));

    expect(confirmSpy).toHaveBeenCalled();
    const fetchMock = vi.mocked(fetch);
    expect(
      fetchMock.mock.calls.some(([url]) => (url as string).toString().includes("/permanent")),
    ).toBe(false);
    confirmSpy.mockRestore();
  });
});
