import { youtubeVideoId } from "@kiranabar/validation";
import { useState, type ChangeEvent, type FormEvent } from "react";
import { Button } from "../components/Button";
import { buttonClasses } from "../lib/button-classes";
import { inputClass } from "../lib/ui";
import { uploadVideo } from "../lib/uploads";

/**
 * A product's one video: an MP4/WebM uploaded straight away, or a YouTube
 * link applied with "Use link". Reports each change through `onChange`
 * (`null` for none), which may save it -- a failure is shown here and the
 * video stays as it was.
 */
export function ProductVideoField({
  value,
  onChange,
}: {
  value: string | null;
  onChange: (url: string | null) => void | Promise<void>;
}) {
  const [link, setLink] = useState("");
  const [busy, setBusy] = useState<"uploading" | "saving" | null>(null);
  const [error, setError] = useState<string | null>(null);

  const youtubeId = value ? youtubeVideoId(value) : null;

  async function apply(url: string | null): Promise<boolean> {
    setBusy((current) => current ?? "saving");
    try {
      await onChange(url);
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save the video");
      return false;
    } finally {
      setBusy(null);
    }
  }

  async function handleFile(event: ChangeEvent<HTMLInputElement>): Promise<void> {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;

    setError(null);
    setBusy("uploading");
    try {
      const { url } = await uploadVideo(file);
      await apply(url);
    } catch (err) {
      // The API's message says what's wrong (type, size, not set up).
      setError(err instanceof Error ? err.message : "Failed to upload video");
      setBusy(null);
    } finally {
      // Lets the same file be picked again after an error or a removal.
      input.value = "";
    }
  }

  async function handleLink(event: FormEvent): Promise<void> {
    event.preventDefault();
    setError(null);
    const pasted = link.trim();
    if (!youtubeVideoId(pasted)) {
      setError("Paste a YouTube video link, e.g. https://youtu.be/…");
      return;
    }
    if (await apply(pasted)) setLink("");
  }

  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
      <div className="aspect-video w-full shrink-0 overflow-hidden rounded-md border border-gray-200 bg-gray-50 sm:w-56">
        {youtubeId ? (
          <img
            src={`https://i.ytimg.com/vi/${youtubeId}/hqdefault.jpg`}
            alt="YouTube video preview"
            className="h-full w-full object-cover"
          />
        ) : value ? (
          <video src={value} controls preload="metadata" className="h-full w-full bg-black" />
        ) : (
          <div
            className="flex h-full w-full items-center justify-center text-xs text-gray-400"
            aria-hidden="true"
          >
            No video
          </div>
        )}
      </div>

      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <label
            htmlFor="product-video-file"
            className={buttonClasses(
              "secondary",
              busy ? "pointer-events-none opacity-50" : "cursor-pointer",
            )}
          >
            {busy === "uploading" ? "Uploading…" : value ? "Replace video" : "Upload video"}
          </label>
          <input
            id="product-video-file"
            type="file"
            aria-label="Upload a video file"
            accept="video/mp4,video/webm"
            disabled={busy !== null}
            onChange={(event) => void handleFile(event)}
            className="sr-only"
          />
          {value && (
            <Button
              type="button"
              variant="danger"
              onClick={() => {
                setError(null);
                void apply(null);
              }}
              disabled={busy !== null}
            >
              Remove video
            </Button>
          )}
        </div>

        {/* A div, not a form: this sits inside the product form on the new-product page. */}
        <div className="flex flex-col gap-1">
          <label htmlFor="product-video-link" className="text-xs text-gray-500">
            or paste a YouTube link
          </label>
          <div className="flex gap-2">
            <input
              id="product-video-link"
              type="url"
              inputMode="url"
              aria-label="YouTube link"
              placeholder="https://youtu.be/…"
              value={link}
              onChange={(event) => setLink(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") void handleLink(event);
              }}
              disabled={busy !== null}
              className={inputClass}
            />
            <Button
              type="button"
              variant="secondary"
              onClick={(event) => void handleLink(event)}
              disabled={busy !== null || link.trim() === ""}
              className="shrink-0"
            >
              Use link
            </Button>
          </div>
        </div>

        <p className="text-xs text-gray-500">
          MP4 or WebM up to 50 MB, or a YouTube link for longer videos. The store&apos;s product
          page opens on it, before the photos.
        </p>
        {error && (
          <p role="alert" className="text-sm text-red-600">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}
