import { useState, type ChangeEvent } from "react";
import { buttonClasses } from "../lib/button-classes";
import { uploadImage } from "../lib/uploads";
import { Button } from "./Button";

const ACCEPTED_TYPES = "image/jpeg,image/png,image/webp,image/gif";

/**
 * Picks an image file, uploads it straight away, and reports the stored
 * URL through `onChange` -- the surrounding form saves that URL like any
 * other field. `null` means no image.
 */
export function ImageUploadField({
  id,
  label,
  value,
  onChange,
}: {
  id: string;
  label: string;
  value: string | null;
  onChange: (url: string | null) => void;
}) {
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleFile(event: ChangeEvent<HTMLInputElement>): Promise<void> {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;

    setError(null);
    setUploading(true);
    try {
      const { url } = await uploadImage(file);
      onChange(url);
    } catch (err) {
      // The API's message says what's wrong (type, size, not set up).
      setError(err instanceof Error ? err.message : "Failed to upload image");
    } finally {
      setUploading(false);
      // Lets the same file be picked again after an error or a removal.
      input.value = "";
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <span className="text-sm font-medium text-gray-700">{label}</span>
      <div className="flex items-center gap-4">
        {value ? (
          <img
            src={value}
            alt={`${label} preview`}
            className="h-24 w-24 rounded-md border border-gray-200 object-cover"
          />
        ) : (
          <div
            className="flex h-24 w-24 items-center justify-center rounded-md border border-dashed border-gray-300 text-xs text-gray-400"
            aria-hidden="true"
          >
            No image
          </div>
        )}
        <div className="flex flex-col items-start gap-2">
          <label
            htmlFor={id}
            className={buttonClasses(
              "secondary",
              uploading ? "pointer-events-none opacity-50" : "cursor-pointer",
            )}
          >
            {uploading ? "Uploading…" : value ? "Replace image" : "Upload image"}
          </label>
          <input
            id={id}
            type="file"
            aria-label={label}
            accept={ACCEPTED_TYPES}
            disabled={uploading}
            onChange={(event) => void handleFile(event)}
            className="sr-only"
          />
          {value && (
            <Button
              type="button"
              variant="danger"
              onClick={() => onChange(null)}
              disabled={uploading}
            >
              Remove image
            </Button>
          )}
          <p className="text-xs text-gray-500">JPEG, PNG, WebP, or GIF, up to 5 MB.</p>
        </div>
      </div>
      {error && (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}
