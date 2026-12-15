import type { Slide } from "@kiranabar/types";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { jsonResponse, mockFetchRoutes } from "../test/mock-fetch";
import { SlideFormPage } from "./SlideFormPage";

const WIDE = "http://localhost:7070/kiranabar-images/images/wide.jpg";
const TALL = "http://localhost:7070/kiranabar-images/images/tall.jpg";

function slide(overrides: Partial<Slide> = {}): Slide {
  return {
    id: "s1",
    imageUrl: WIDE,
    mobileImageUrl: null,
    heading: "Winter sale",
    text: "Up to 50% off",
    buttonLabel: "Shop now",
    buttonUrl: "/products",
    position: 0,
    isActive: true,
    startsAt: "2026-12-20T04:00:00.000Z",
    endsAt: null,
    createdAt: "2026-12-01T00:00:00.000Z",
    updatedAt: "2026-12-01T00:00:00.000Z",
    ...overrides,
  };
}

function SlidesListStub() {
  const state = useLocation().state as { message?: string } | null;
  return <p>{state?.message ?? "slides list"}</p>;
}

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/slides" element={<SlidesListStub />} />
        <Route path="/slides/new" element={<SlideFormPage />} />
        <Route path="/slides/:id" element={<SlideFormPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

const file = (name: string) => new File(["fake image"], name, { type: "image/jpeg" });

describe("SlideFormPage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("creates a slide with both images, text, a button, and a start date", async () => {
    let posted: unknown;
    const uploads = [WIDE, TALL];
    mockFetchRoutes({
      "POST /uploads/images": () => jsonResponse({ data: { url: uploads.shift() } }, 201),
      "POST /slides": (init) => {
        posted = JSON.parse(init?.body as string);
        return jsonResponse({ data: slide() }, 201);
      },
    });

    renderAt("/slides/new");
    const user = userEvent.setup();

    await user.upload(screen.getByLabelText("Desktop image"), file("wide.jpg"));
    await screen.findByAltText("Desktop image preview");
    await user.upload(screen.getByLabelText("Phone image"), file("tall.jpg"));
    await screen.findByAltText("Phone image preview");
    await user.type(screen.getByLabelText("Heading"), "Winter sale");
    await user.type(screen.getByLabelText("Text"), "Up to 50% off");
    await user.type(screen.getByLabelText("Button label"), "Shop now");
    await user.type(screen.getByLabelText("Button link"), "/products");
    fireEvent.change(screen.getByLabelText("Show from"), {
      target: { value: "2026-12-20T09:00" },
    });
    await user.click(screen.getByRole("button", { name: "Create slide" }));

    expect(await screen.findByText("Slide created.")).toBeInTheDocument();
    expect(posted).toEqual({
      imageUrl: WIDE,
      mobileImageUrl: TALL,
      heading: "Winter sale",
      text: "Up to 50% off",
      buttonLabel: "Shop now",
      buttonUrl: "/products",
      isActive: true,
      // The admin's local time, sent as an instant.
      startsAt: new Date("2026-12-20T09:00").toISOString(),
    });
  });

  it("won't save a slide without a desktop image", async () => {
    mockFetchRoutes({});

    renderAt("/slides/new");
    const user = userEvent.setup();
    await user.type(screen.getByLabelText("Heading"), "Winter sale");
    await user.click(screen.getByRole("button", { name: "Create slide" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Upload a desktop image");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("explains a rule the slide breaks, in words", async () => {
    mockFetchRoutes({
      "POST /uploads/images": () => jsonResponse({ data: { url: WIDE } }, 201),
    });

    renderAt("/slides/new");
    const user = userEvent.setup();
    await user.upload(screen.getByLabelText("Desktop image"), file("wide.jpg"));
    await screen.findByAltText("Desktop image preview");
    await user.type(screen.getByLabelText("Button label"), "Shop now");
    await user.click(screen.getByRole("button", { name: "Create slide" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "A button needs both a label and a link",
    );
  });

  it("edits a slide: shows what's saved, clears emptied fields, and can hide it", async () => {
    let patched: unknown;
    mockFetchRoutes({
      "GET /slides/s1": () => jsonResponse({ data: slide() }),
      "PATCH /slides/s1": (init) => {
        patched = JSON.parse(init?.body as string);
        return jsonResponse({ data: slide({ text: null, isActive: false }) });
      },
    });

    renderAt("/slides/s1");
    const user = userEvent.setup();

    expect(await screen.findByLabelText("Heading")).toHaveValue("Winter sale");
    expect(screen.getByAltText("Desktop image preview")).toHaveAttribute("src", WIDE);
    expect(screen.getByLabelText("Show from")).toHaveValue(
      toLocalInput("2026-12-20T04:00:00.000Z"),
    );
    await user.clear(screen.getByLabelText("Text"));
    await user.click(screen.getByLabelText("Show on the store"));
    await user.click(screen.getByRole("button", { name: "Save changes" }));

    expect(await screen.findByText("Saved.")).toBeInTheDocument();
    expect(patched).toMatchObject({
      heading: "Winter sale",
      text: null,
      isActive: false,
      mobileImageUrl: null,
      startsAt: "2026-12-20T04:00:00.000Z",
      endsAt: null,
    });
  });

  it("shows an error when the slide can't be loaded", async () => {
    mockFetchRoutes({
      "GET /slides/s1": () =>
        jsonResponse({ error: { code: "NOT_FOUND", message: "Slide not found" } }, 404),
    });

    renderAt("/slides/s1");

    expect(await screen.findByRole("alert")).toHaveTextContent("Slide not found");
  });
});

/** What a datetime-local input shows for an instant, in the test machine's time zone. */
function toLocalInput(iso: string): string {
  const date = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
