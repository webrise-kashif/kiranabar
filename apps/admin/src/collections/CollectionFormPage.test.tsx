import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { jsonResponse, mockFetchRoutes } from "../test/mock-fetch";
import { CollectionFormPage } from "./CollectionFormPage";

function CollectionsListStub() {
  const location = useLocation();
  const state = location.state as { message?: string } | null;
  return <p>{state?.message ?? "collections list"}</p>;
}

const COLLECTION = {
  id: "c1",
  name: "Shirts",
  slug: "shirts",
  description: null,
  status: "ACTIVE",
  parentId: null,
  imageUrl: null,
};

const IMAGE_URL = "http://localhost:7070/kiranabar-images/images/shirts.png";

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/collections" element={<CollectionsListStub />} />
        <Route path="/collections/new" element={<CollectionFormPage />} />
        <Route path="/collections/:id" element={<CollectionFormPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("CollectionFormPage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("creates a collection from the form", async () => {
    mockFetchRoutes({
      "GET /collections": () =>
        jsonResponse({ data: { items: [], total: 0, page: 1, pageSize: 100 } }),
      "POST /collections": () => jsonResponse({ data: COLLECTION }, 201),
    });

    renderAt("/collections/new");
    const user = userEvent.setup();

    await user.type(screen.getByLabelText(/^Name/), "Shirts");
    await user.type(screen.getByLabelText(/^Slug/), "shirts");
    await user.click(screen.getByRole("button", { name: "Create collection" }));

    await vi.waitFor(() => {
      const fetchMock = vi.mocked(fetch);
      expect(
        fetchMock.mock.calls.some(
          ([, init]) => (init as RequestInit | undefined)?.method === "POST",
        ),
      ).toBe(true);
    });

    expect(await screen.findByText('Collection "Shirts" created.')).toBeInTheDocument();
  });

  it("creates a collection with an uploaded image", async () => {
    let postBody: unknown;
    mockFetchRoutes({
      "GET /collections": () =>
        jsonResponse({ data: { items: [], total: 0, page: 1, pageSize: 100 } }),
      "POST /uploads/images": () => jsonResponse({ data: { url: IMAGE_URL } }, 201),
      "POST /collections": (init) => {
        postBody = JSON.parse(init?.body as string);
        return jsonResponse({ data: { ...COLLECTION, imageUrl: IMAGE_URL } }, 201);
      },
    });

    renderAt("/collections/new");
    const user = userEvent.setup();

    await user.type(screen.getByLabelText(/^Name/), "Shirts");
    await user.type(screen.getByLabelText(/^Slug/), "shirts");
    await user.upload(
      screen.getByLabelText("Image"),
      new File(["png-bytes"], "shirts.png", { type: "image/png" }),
    );
    await screen.findByRole("img", { name: "Image preview" });
    await user.click(screen.getByRole("button", { name: "Create collection" }));

    expect(await screen.findByText('Collection "Shirts" created.')).toBeInTheDocument();
    expect(postBody).toMatchObject({ name: "Shirts", imageUrl: IMAGE_URL });
  });

  it("removes an existing collection's image", async () => {
    const withImage = { ...COLLECTION, imageUrl: IMAGE_URL };
    let patchBody: unknown;
    mockFetchRoutes({
      "GET /collections/c1": () => jsonResponse({ data: withImage }),
      "GET /collections": () =>
        jsonResponse({ data: { items: [withImage], total: 1, page: 1, pageSize: 100 } }),
      "PATCH /collections/c1": (init) => {
        patchBody = JSON.parse(init?.body as string);
        return jsonResponse({ data: COLLECTION });
      },
    });

    renderAt("/collections/c1");
    const user = userEvent.setup();

    expect(await screen.findByRole("img", { name: "Image preview" })).toHaveAttribute(
      "src",
      IMAGE_URL,
    );
    await user.click(screen.getByRole("button", { name: "Remove image" }));
    await user.click(screen.getByRole("button", { name: "Save changes" }));

    expect(await screen.findByText("Saved.")).toBeInTheDocument();
    expect(patchBody).toMatchObject({ imageUrl: null });
  });

  it("loads an existing collection's fields for editing", async () => {
    mockFetchRoutes({
      "GET /collections/c1": () => jsonResponse({ data: COLLECTION }),
      "GET /collections": () =>
        jsonResponse({ data: { items: [COLLECTION], total: 1, page: 1, pageSize: 100 } }),
    });

    renderAt("/collections/c1");

    expect(await screen.findByDisplayValue("Shirts")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Edit Shirts" })).toBeInTheDocument();
  });

  it("clears the description and parent when emptied on edit", async () => {
    const child = {
      ...COLLECTION,
      id: "c2",
      name: "Tees",
      slug: "tees",
      description: "Short sleeves",
      parentId: "c1",
    };
    let patchBody: unknown;
    mockFetchRoutes({
      "GET /collections/c2": () => jsonResponse({ data: child }),
      "GET /collections": () =>
        jsonResponse({ data: { items: [COLLECTION, child], total: 2, page: 1, pageSize: 100 } }),
      "PATCH /collections/c2": (init) => {
        patchBody = JSON.parse(init?.body as string);
        return jsonResponse({ data: { ...child, description: null, parentId: null } });
      },
    });

    renderAt("/collections/c2");
    const user = userEvent.setup();

    await user.clear(await screen.findByLabelText(/^Description/));
    await user.selectOptions(screen.getByLabelText(/^Parent collection/), "None");
    await user.click(screen.getByRole("button", { name: "Save changes" }));

    expect(await screen.findByText("Saved.")).toBeInTheDocument();
    // An emptied field must be sent as null ("clear it") -- omitting it
    // would leave the stored value unchanged.
    expect(patchBody).toMatchObject({ description: null, parentId: null });
  });
});
