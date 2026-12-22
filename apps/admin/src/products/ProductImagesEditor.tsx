import type { ProductImage } from "@kiranabar/types";
import { useState, type ChangeEvent, type FormEvent } from "react";
import { Button } from "../components/Button";
import { Field } from "../components/Field";
import { buttonClasses } from "../lib/button-classes";
import { inputClass } from "../lib/ui";
import { uploadImage } from "../lib/uploads";
import { addProductImage, removeProductImage } from "./api";

export function ProductImagesEditor({
  productId,
  images,
  onChange,
}: {
  productId: string;
  images: ProductImage[];
  onChange: () => void;
}) {
  const [url, setUrl] = useState("");
  const [altText, setAltText] = useState("");
  const [isPrimary, setIsPrimary] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleAdd(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await addProductImage(productId, { url, altText: altText || undefined, isPrimary });
      setUrl("");
      setAltText("");
      setIsPrimary(false);
      onChange();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to add image");
    } finally {
      setSubmitting(false);
    }
  }

  /** Uploads the chosen file, then adds it with the alt text and primary flag above. */
  async function handleUpload(event: ChangeEvent<HTMLInputElement>): Promise<void> {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;

    setError(null);
    setSubmitting(true);
    try {
      const uploaded = await uploadImage(file);
      await addProductImage(productId, {
        url: uploaded.url,
        altText: altText || undefined,
        isPrimary,
      });
      setAltText("");
      setIsPrimary(false);
      onChange();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to upload image");
    } finally {
      setSubmitting(false);
      input.value = "";
    }
  }

  async function handleRemove(imageId: string): Promise<void> {
    setError(null);
    try {
      await removeProductImage(productId, imageId);
      onChange();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to remove image");
    }
  }

  return (
    // Sits in the product page's "Video and images" section, after the video.
    <div>
      <h4 className="mb-3 text-xs font-semibold tracking-wide text-gray-500 uppercase">Images</h4>

      {images.length > 0 && (
        <ul className="mb-4 divide-y divide-gray-100 border-y border-gray-100">
          {images.map((image) => (
            <li key={image.id} className="flex items-center justify-between gap-3 py-2">
              <img
                src={image.url}
                alt=""
                className="h-12 w-12 shrink-0 rounded border border-gray-200 object-cover"
              />
              <span className="min-w-0 flex-1 truncate text-sm text-gray-700">
                {image.url} {image.isPrimary && <span className="text-gray-400">(primary)</span>}
              </span>
              <Button
                type="button"
                variant="danger"
                onClick={() => void handleRemove(image.id)}
                className="shrink-0"
              >
                Remove
              </Button>
            </li>
          ))}
        </ul>
      )}
      {images.length === 0 && <p className="mb-4 text-sm text-gray-500">No images yet.</p>}

      <form onSubmit={(event) => void handleAdd(event)} className="flex flex-wrap items-end gap-4">
        <div className="w-72">
          <Field label="Image URL" htmlFor="image-url" required>
            <input
              id="image-url"
              type="url"
              value={url}
              onChange={(event) => setUrl(event.target.value)}
              required
              className={inputClass}
            />
          </Field>
        </div>
        <div className="w-48">
          <Field label="Alt text" htmlFor="image-alt">
            <input
              id="image-alt"
              type="text"
              value={altText}
              onChange={(event) => setAltText(event.target.value)}
              className={inputClass}
            />
          </Field>
        </div>
        <label className="mb-2 flex items-center gap-2 text-sm text-gray-700">
          <input
            type="checkbox"
            checked={isPrimary}
            onChange={(event) => setIsPrimary(event.target.checked)}
            className="h-4 w-4 rounded border-gray-300 text-primary focus:ring-indigo-500"
          />
          Primary
        </label>
        <Button type="submit" disabled={submitting}>
          Add image
        </Button>
        <span className="mb-2 text-sm text-gray-500">or</span>
        <label
          className={buttonClasses(
            "secondary",
            submitting ? "pointer-events-none opacity-50" : "cursor-pointer",
          )}
        >
          {submitting ? "Uploading…" : "Upload image"}
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            aria-label="Upload an image file"
            disabled={submitting}
            onChange={(event) => void handleUpload(event)}
            className="sr-only"
          />
        </label>
      </form>
      <p className="mt-2 text-xs text-gray-500">
        Paste an image URL, or upload a JPEG, PNG, WebP, or GIF up to 5 MB. Alt text and Primary
        apply to either.
      </p>
      {error && (
        <p role="alert" className="mt-3 text-sm text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}
