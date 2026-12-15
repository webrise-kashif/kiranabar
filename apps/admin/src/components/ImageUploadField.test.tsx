import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { jsonResponse, mockFetchRoutes } from "../test/mock-fetch";
import { ImageUploadField } from "./ImageUploadField";

const UPLOADED_URL = "http://localhost:7070/kiranabar-images/images/abc.png";

/** Holds the field's value the way a form would, and shows it. */
function Harness({ initial = null }: { initial?: string | null }) {
  const [url, setUrl] = useState<string | null>(initial);
  return (
    <>
      <ImageUploadField id="image" label="Image" value={url} onChange={setUrl} />
      <output data-testid="value">{url ?? "none"}</output>
    </>
  );
}

const photo = () => new File(["png-bytes"], "rings.png", { type: "image/png" });

describe("ImageUploadField", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("uploads the chosen file and shows it", async () => {
    let sent: FormData | undefined;
    mockFetchRoutes({
      "POST /uploads/images": (init) => {
        sent = init?.body as FormData;
        return jsonResponse({ data: { url: UPLOADED_URL } }, 201);
      },
    });
    render(<Harness />);

    await userEvent.setup().upload(screen.getByLabelText("Image"), photo());

    expect(await screen.findByRole("img", { name: "Image preview" })).toHaveAttribute(
      "src",
      UPLOADED_URL,
    );
    expect(screen.getByTestId("value")).toHaveTextContent(UPLOADED_URL);
    expect((sent?.get("file") as File).name).toBe("rings.png");
  });

  it("shows why the server refused the file, keeping the previous value", async () => {
    mockFetchRoutes({
      "POST /uploads/images": () =>
        jsonResponse(
          { error: { code: "BAD_REQUEST", message: "Choose a JPEG, PNG, WebP, or GIF image" } },
          400,
        ),
    });
    render(<Harness />);

    await userEvent.setup().upload(screen.getByLabelText("Image"), photo());

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Choose a JPEG, PNG, WebP, or GIF image",
    );
    expect(screen.getByTestId("value")).toHaveTextContent("none");
  });

  it("shows an existing image and removes it", async () => {
    render(<Harness initial={UPLOADED_URL} />);

    expect(screen.getByRole("img", { name: "Image preview" })).toHaveAttribute("src", UPLOADED_URL);
    await userEvent.setup().click(screen.getByRole("button", { name: "Remove image" }));

    expect(screen.queryByRole("img", { name: "Image preview" })).not.toBeInTheDocument();
    expect(screen.getByTestId("value")).toHaveTextContent("none");
  });
});
