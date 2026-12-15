import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { jsonResponse, mockFetchRoutes } from "../test/mock-fetch";
import { ProductImagesEditor } from "./ProductImagesEditor";

const IMAGE = {
  id: "img1",
  url: "https://cdn.example.com/tee.jpg",
  altText: null,
  position: 0,
  isPrimary: true,
  variantId: null,
};

describe("ProductImagesEditor", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("lists existing images and marks the primary one", () => {
    render(<ProductImagesEditor productId="p1" images={[IMAGE]} onChange={vi.fn()} />);

    expect(screen.getByText(/tee\.jpg/)).toBeInTheDocument();
    expect(screen.getByText(/\(primary\)/)).toBeInTheDocument();
  });

  it("shows an empty state with no images", () => {
    render(<ProductImagesEditor productId="p1" images={[]} onChange={vi.fn()} />);

    expect(screen.getByText("No images yet.")).toBeInTheDocument();
  });

  it("adds an image and calls onChange", async () => {
    mockFetchRoutes({
      "POST /products/p1/images": () => jsonResponse({ data: IMAGE }, 201),
    });
    const onChange = vi.fn();

    render(<ProductImagesEditor productId="p1" images={[]} onChange={onChange} />);
    const user = userEvent.setup();

    await user.type(screen.getByLabelText(/^Image URL/), "https://cdn.example.com/tee.jpg");
    await user.click(screen.getByRole("button", { name: "Add image" }));

    await vi.waitFor(() => {
      expect(onChange).toHaveBeenCalled();
    });
  });

  it("uploads a file and adds it to the product, with its alt text and primary flag", async () => {
    const uploadedUrl = "http://localhost:7070/kiranabar-images/images/tee-back.png";
    let addBody: unknown;
    mockFetchRoutes({
      "POST /uploads/images": () => jsonResponse({ data: { url: uploadedUrl } }, 201),
      "POST /products/p1/images": (init) => {
        addBody = JSON.parse(init?.body as string);
        return jsonResponse({ data: { ...IMAGE, url: uploadedUrl } }, 201);
      },
    });
    const onChange = vi.fn();

    render(<ProductImagesEditor productId="p1" images={[]} onChange={onChange} />);
    const user = userEvent.setup();

    await user.type(screen.getByLabelText("Alt text"), "Tee, back");
    await user.click(screen.getByLabelText("Primary"));
    await user.upload(
      screen.getByLabelText("Upload an image file"),
      new File(["png-bytes"], "tee-back.png", { type: "image/png" }),
    );

    await vi.waitFor(() => {
      expect(onChange).toHaveBeenCalled();
    });
    expect(addBody).toEqual({ url: uploadedUrl, altText: "Tee, back", isPrimary: true });
  });

  it("shows why an upload was refused, adding nothing", async () => {
    mockFetchRoutes({
      "POST /uploads/images": () =>
        jsonResponse(
          { error: { code: "PAYLOAD_TOO_LARGE", message: "Images can be at most 5 MB" } },
          413,
        ),
    });
    const onChange = vi.fn();

    render(<ProductImagesEditor productId="p1" images={[]} onChange={onChange} />);

    await userEvent
      .setup()
      .upload(
        screen.getByLabelText("Upload an image file"),
        new File(["png-bytes"], "huge.png", { type: "image/png" }),
      );

    expect(await screen.findByRole("alert")).toHaveTextContent("Images can be at most 5 MB");
    expect(onChange).not.toHaveBeenCalled();
  });

  it("removes an image and calls onChange", async () => {
    mockFetchRoutes({
      "DELETE /products/p1/images/img1": () => jsonResponse({ data: { success: true } }),
    });
    const onChange = vi.fn();

    render(<ProductImagesEditor productId="p1" images={[IMAGE]} onChange={onChange} />);
    const user = userEvent.setup();

    await user.click(screen.getByRole("button", { name: "Remove" }));

    await vi.waitFor(() => {
      expect(onChange).toHaveBeenCalled();
    });
  });
});
