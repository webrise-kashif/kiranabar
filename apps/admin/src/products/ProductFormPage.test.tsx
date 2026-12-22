import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { jsonResponse, mockFetchRoutes } from "../test/mock-fetch";
import { ProductFormPage } from "./ProductFormPage";

function ProductsListStub() {
  const location = useLocation();
  const state = location.state as { message?: string } | null;
  return <p>{state?.message ?? "products list"}</p>;
}

const PRODUCT = {
  id: "p1",
  name: "Classic Tee",
  slug: "classic-tee",
  description: null,
  sku: "TSHIRT-001",
  price: "24.99",
  salePrice: null,
  currency: "USD",
  status: "ACTIVE",
  collectionId: null,
  collection: null,
  images: [],
  videoUrl: null,
  inventory: { quantityAvailable: 10, quantityReserved: 0, version: 0 },
  variants: [],
};

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/products" element={<ProductsListStub />} />
        <Route path="/products/new" element={<ProductFormPage />} />
        <Route path="/products/:id" element={<ProductFormPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("ProductFormPage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  // After creating, the admin lands on the new product's page -- where
  // images, stock, and variants are managed -- rather than back on the list,
  // where those options were easy to miss.
  it("creates a product and opens its page to add images, stock, and variants", async () => {
    let postBody: unknown;
    mockFetchRoutes({
      "GET /collections": () =>
        jsonResponse({ data: { items: [], total: 0, page: 1, pageSize: 100 } }),
      "POST /products": (init) => {
        postBody = JSON.parse(init?.body as string);
        return jsonResponse({ data: PRODUCT }, 201);
      },
      "GET /products/p1/inventory": () =>
        jsonResponse({ data: { quantityAvailable: 10, quantityReserved: 0, version: 0 } }),
      "GET /products/p1": () => jsonResponse({ data: PRODUCT }),
    });

    renderAt("/products/new");
    const user = userEvent.setup();

    await user.type(screen.getByLabelText(/^Name/), "Classic Tee");
    await user.type(screen.getByLabelText(/^Slug/), "classic-tee");
    await user.type(screen.getByLabelText(/^SKU/), "TSHIRT-001");
    await user.type(screen.getByLabelText(/^Price/), "24.99");
    await user.click(screen.getByRole("button", { name: "Create product" }));

    expect(await screen.findByRole("heading", { name: "Edit Classic Tee" })).toBeInTheDocument();
    expect(
      screen.getByText('Product "Classic Tee" created. Add images, stock, and variants below.'),
    ).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Images" })).toBeInTheDocument();
    expect(postBody).toMatchObject({ name: "Classic Tee", currency: "PKR" });
  });

  it("creates a product with an uploaded image as its primary photo", async () => {
    const imageUrl = "http://localhost:7070/kiranabar-images/images/tee.png";
    let postBody: unknown;
    mockFetchRoutes({
      "GET /collections": () =>
        jsonResponse({ data: { items: [], total: 0, page: 1, pageSize: 100 } }),
      "POST /uploads/images": () => jsonResponse({ data: { url: imageUrl } }, 201),
      "POST /products": (init) => {
        postBody = JSON.parse(init?.body as string);
        return jsonResponse({ data: PRODUCT }, 201);
      },
      "GET /products/p1/inventory": () =>
        jsonResponse({ data: { quantityAvailable: 10, quantityReserved: 0, version: 0 } }),
      "GET /products/p1": () => jsonResponse({ data: PRODUCT }),
    });

    renderAt("/products/new");
    const user = userEvent.setup();

    await user.type(screen.getByLabelText(/^Name/), "Classic Tee");
    await user.type(screen.getByLabelText(/^Slug/), "classic-tee");
    await user.type(screen.getByLabelText(/^SKU/), "TSHIRT-001");
    await user.type(screen.getByLabelText(/^Price/), "24.99");
    await user.upload(
      screen.getByLabelText("Image"),
      new File(["png-bytes"], "tee.png", { type: "image/png" }),
    );
    await screen.findByRole("img", { name: "Image preview" });
    await user.click(screen.getByRole("button", { name: "Create product" }));

    expect(await screen.findByRole("heading", { name: "Edit Classic Tee" })).toBeInTheDocument();
    expect(postBody).toMatchObject({ images: [{ url: imageUrl, isPrimary: true }] });
  });

  it("states the store currency as a note instead of showing a currency field", async () => {
    mockFetchRoutes({
      "GET /collections": () =>
        jsonResponse({ data: { items: [], total: 0, page: 1, pageSize: 100 } }),
    });

    renderAt("/products/new");

    expect(screen.queryByLabelText(/^Currency/)).not.toBeInTheDocument();
    expect(screen.getByText("Prices are in PKR.")).toBeInTheDocument();
    expect(screen.getByLabelText(/^Price/)).toHaveAccessibleDescription("PKR");
    expect(screen.getByLabelText(/^Sale price/)).toHaveAccessibleDescription("PKR");
  });

  it("tells staff how to format the description", async () => {
    mockFetchRoutes({
      "GET /collections": () =>
        jsonResponse({ data: { items: [], total: 0, page: 1, pageSize: 100 } }),
    });

    renderAt("/products/new");

    expect(
      screen.getByText(
        "**bold**, *italic*, a line starting with - for a bullet, 1. for a numbered item, # for a heading. Leave a blank line between paragraphs.",
      ),
    ).toBeInTheDocument();
  });

  it("loads an existing product's fields for editing", async () => {
    mockFetchRoutes({
      "GET /collections": () =>
        jsonResponse({ data: { items: [], total: 0, page: 1, pageSize: 100 } }),
      "GET /products/p1/inventory": () =>
        jsonResponse({ data: { quantityAvailable: 10, quantityReserved: 0, version: 0 } }),
      "GET /products/p1": () => jsonResponse({ data: PRODUCT }),
    });

    renderAt("/products/p1");

    expect(await screen.findByDisplayValue("Classic Tee")).toBeInTheDocument();
    expect(screen.getByDisplayValue("TSHIRT-001")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Edit Classic Tee" })).toBeInTheDocument();
  });

  it("clears the sale price and description when their fields are emptied on edit", async () => {
    const onSale = { ...PRODUCT, description: "Soft cotton", salePrice: "19.99" };
    let patchBody: unknown;
    mockFetchRoutes({
      "GET /collections": () =>
        jsonResponse({ data: { items: [], total: 0, page: 1, pageSize: 100 } }),
      "GET /products/p1/inventory": () =>
        jsonResponse({ data: { quantityAvailable: 10, quantityReserved: 0, version: 0 } }),
      "GET /products/p1": () => jsonResponse({ data: onSale }),
      "PATCH /products/p1": (init) => {
        patchBody = JSON.parse(init?.body as string);
        return jsonResponse({ data: PRODUCT });
      },
    });

    renderAt("/products/p1");
    const user = userEvent.setup();

    // Scoped to the product form: the variants editor on the same page has
    // its own "Sale price" field.
    const saveButton = await screen.findByRole("button", { name: "Save changes" });
    const productForm = within(saveButton.closest("form")!);
    await user.clear(productForm.getByLabelText(/^Sale price/));
    await user.clear(productForm.getByLabelText(/^Description/));
    await user.click(saveButton);

    expect(await screen.findByText("Saved.")).toBeInTheDocument();
    // An emptied field must be sent as null ("clear it") -- omitting it
    // would leave the stored value unchanged.
    expect(patchBody).toMatchObject({ salePrice: null, description: null });
  });

  describe("video", () => {
    const YOUTUBE = "https://youtu.be/dQw4w9WgXcQ";
    const COLLECTIONS = () =>
      jsonResponse({ data: { items: [], total: 0, page: 1, pageSize: 100 } });
    const INVENTORY = () =>
      jsonResponse({ data: { quantityAvailable: 10, quantityReserved: 0, version: 0 } });

    it("puts the video first, then the image, and creates the product with it", async () => {
      let postBody: unknown;
      mockFetchRoutes({
        "GET /collections": COLLECTIONS,
        "POST /products": (init) => {
          postBody = JSON.parse(init?.body as string);
          return jsonResponse({ data: PRODUCT }, 201);
        },
        "GET /products/p1/inventory": INVENTORY,
        "GET /products/p1": () => jsonResponse({ data: PRODUCT }),
      });

      renderAt("/products/new");
      const user = userEvent.setup();

      const video = screen.getByLabelText("Upload a video file");
      const image = screen.getByLabelText("Image");
      expect(video.compareDocumentPosition(image) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

      await user.type(screen.getByLabelText(/^Name/), "Classic Tee");
      await user.type(screen.getByLabelText(/^Slug/), "classic-tee");
      await user.type(screen.getByLabelText(/^SKU/), "TSHIRT-001");
      await user.type(screen.getByLabelText(/^Price/), "24.99");
      await user.type(screen.getByLabelText("YouTube link"), YOUTUBE);
      await user.click(screen.getByRole("button", { name: "Use link" }));
      await user.click(screen.getByRole("button", { name: "Create product" }));

      expect(await screen.findByRole("heading", { name: "Edit Classic Tee" })).toBeInTheDocument();
      expect(postBody).toMatchObject({ videoUrl: YOUTUBE });
    });

    it("manages an existing product's video in its media section, saving straight away", async () => {
      const patches: unknown[] = [];
      let current: Record<string, unknown> = { ...PRODUCT, videoUrl: YOUTUBE };
      mockFetchRoutes({
        "GET /collections": COLLECTIONS,
        "GET /products/p1/inventory": INVENTORY,
        "GET /products/p1": () => jsonResponse({ data: current }),
        "PATCH /products/p1": (init) => {
          const body = JSON.parse(init?.body as string) as Record<string, unknown>;
          patches.push(body);
          current = { ...current, ...body };
          return jsonResponse({ data: current });
        },
      });

      renderAt("/products/p1");
      const user = userEvent.setup();

      const media = within(
        (await screen.findByRole("heading", { name: "Video and images" })).closest("section")!,
      );
      // Not part of the details form above.
      const saveButton = screen.getByRole("button", { name: "Save changes" });
      expect(within(saveButton.closest("form")!).queryByLabelText("YouTube link")).toBeNull();
      expect(media.getByRole("img", { name: "YouTube video preview" })).toBeInTheDocument();

      await user.click(media.getByRole("button", { name: "Remove video" }));

      expect(await media.findByText("No video")).toBeInTheDocument();
      expect(patches).toEqual([{ videoUrl: null }]);
    });

    it("shows why a video couldn't be saved", async () => {
      mockFetchRoutes({
        "GET /collections": COLLECTIONS,
        "GET /products/p1/inventory": INVENTORY,
        "GET /products/p1": () => jsonResponse({ data: { ...PRODUCT, videoUrl: YOUTUBE } }),
        "PATCH /products/p1": () =>
          jsonResponse({ error: { code: "FORBIDDEN", message: "Not allowed" } }, 403),
      });

      renderAt("/products/p1");

      await userEvent.setup().click(await screen.findByRole("button", { name: "Remove video" }));

      expect(await screen.findByRole("alert")).toHaveTextContent("Not allowed");
      expect(screen.getByRole("img", { name: "YouTube video preview" })).toBeInTheDocument();
    });
  });
});
