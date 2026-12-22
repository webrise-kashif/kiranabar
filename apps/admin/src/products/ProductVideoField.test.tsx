import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { jsonResponse, mockFetchRoutes } from "../test/mock-fetch";
import { ProductVideoField } from "./ProductVideoField";

const YOUTUBE = "https://youtu.be/dQw4w9WgXcQ";
const UPLOADED = "http://localhost:7070/kiranabar-images/videos/abc.mp4";

/** Holds the field's value the way a form would, and shows it. */
function Harness({
  initial = null,
  save,
}: {
  initial?: string | null;
  save?: (url: string | null) => Promise<void>;
}) {
  const [url, setUrl] = useState<string | null>(initial);
  return (
    <>
      <ProductVideoField
        value={url}
        onChange={async (next) => {
          await save?.(next);
          setUrl(next);
        }}
      />
      <output data-testid="value">{url ?? "none"}</output>
    </>
  );
}

const clip = () => new File(["mp4-bytes"], "jhumka.mp4", { type: "video/mp4" });

describe("ProductVideoField", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("shows an empty tile until there's a video", () => {
    mockFetchRoutes({});
    render(<Harness />);

    expect(screen.getByText("No video")).toBeInTheDocument();
    expect(screen.getByText("Upload video")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Remove video" })).not.toBeInTheDocument();
  });

  it("uses a pasted YouTube link once asked to, and previews it", async () => {
    mockFetchRoutes({});
    render(<Harness />);
    const user = userEvent.setup();

    await user.type(screen.getByLabelText("YouTube link"), YOUTUBE);
    // Nothing changes while typing.
    expect(screen.getByTestId("value")).toHaveTextContent("none");
    await user.click(screen.getByRole("button", { name: "Use link" }));

    expect(screen.getByTestId("value")).toHaveTextContent(YOUTUBE);
    expect(screen.getByRole("img", { name: "YouTube video preview" })).toHaveAttribute(
      "src",
      "https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg",
    );
    expect(screen.getByLabelText("YouTube link")).toHaveValue("");
  });

  it("refuses a link that isn't a YouTube video", async () => {
    mockFetchRoutes({});
    render(<Harness />);
    const user = userEvent.setup();

    await user.type(screen.getByLabelText("YouTube link"), "https://kiranabar.pk/clip.mp4");
    await user.click(screen.getByRole("button", { name: "Use link" }));

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Paste a YouTube video link, e.g. https://youtu.be/…",
    );
    expect(screen.getByTestId("value")).toHaveTextContent("none");
  });

  it("uploads a video file and plays it back", async () => {
    let sent: FormData | undefined;
    mockFetchRoutes({
      "POST /uploads/videos": (init) => {
        sent = init?.body as FormData;
        return jsonResponse({ data: { url: UPLOADED } }, 201);
      },
    });
    const { container } = render(<Harness />);

    await userEvent.setup().upload(screen.getByLabelText("Upload a video file"), clip());

    expect(await screen.findByTestId("value")).toHaveTextContent(UPLOADED);
    expect((sent?.get("file") as File).name).toBe("jhumka.mp4");
    expect(container.querySelector("video")).toHaveAttribute("src", UPLOADED);
    expect(screen.getByText("Replace video")).toBeInTheDocument();
  });

  it("shows why the server refused the file", async () => {
    mockFetchRoutes({
      "POST /uploads/videos": () =>
        jsonResponse(
          { error: { code: "PAYLOAD_TOO_LARGE", message: "Videos can be at most 50 MB" } },
          413,
        ),
    });
    render(<Harness />);

    await userEvent.setup().upload(screen.getByLabelText("Upload a video file"), clip());

    expect(await screen.findByRole("alert")).toHaveTextContent("Videos can be at most 50 MB");
    expect(screen.getByTestId("value")).toHaveTextContent("none");
  });

  it("removes the video", async () => {
    mockFetchRoutes({});
    render(<Harness initial={UPLOADED} />);

    await userEvent.setup().click(screen.getByRole("button", { name: "Remove video" }));

    expect(screen.getByTestId("value")).toHaveTextContent("none");
    expect(screen.getByText("No video")).toBeInTheDocument();
  });

  it("says so when the change can't be saved, keeping the video", async () => {
    mockFetchRoutes({});
    render(<Harness initial={YOUTUBE} save={() => Promise.reject(new Error("Network is down"))} />);

    await userEvent.setup().click(screen.getByRole("button", { name: "Remove video" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Network is down");
    expect(screen.getByTestId("value")).toHaveTextContent(YOUTUBE);
  });
});
