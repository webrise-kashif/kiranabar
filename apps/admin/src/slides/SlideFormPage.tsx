import type { Slide } from "@kiranabar/types";
import { createSlideSchema, updateSlideSchema } from "@kiranabar/validation";
import { useEffect, useState, type FormEvent } from "react";
import { useNavigate, useParams } from "react-router";
import { Button } from "../components/Button";
import { Field } from "../components/Field";
import { ImageUploadField } from "../components/ImageUploadField";
import { PageHeader } from "../components/PageHeader";
import { inputClass } from "../lib/ui";
import { createSlide, fetchSlide, updateSlide } from "./api";

interface FormState {
  imageUrl: string | null;
  mobileImageUrl: string | null;
  heading: string;
  text: string;
  buttonLabel: string;
  buttonUrl: string;
  isActive: boolean;
  /** datetime-local values ("2026-12-20T09:00"), in the admin's own time zone. */
  startsAt: string;
  endsAt: string;
}

const EMPTY_FORM: FormState = {
  imageUrl: null,
  mobileImageUrl: null,
  heading: "",
  text: "",
  buttonLabel: "",
  buttonUrl: "",
  isActive: true,
  startsAt: "",
  endsAt: "",
};

/** An instant as a datetime-local value in the browser's time zone. */
function toLocalInput(iso: string | null): string {
  if (!iso) return "";
  const date = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** A datetime-local value (read as the browser's local time) as an ISO instant. */
function fromLocalInput(value: string): string | undefined {
  return value === "" ? undefined : new Date(value).toISOString();
}

function toFormState(slide: Slide): FormState {
  return {
    imageUrl: slide.imageUrl,
    mobileImageUrl: slide.mobileImageUrl,
    heading: slide.heading ?? "",
    text: slide.text ?? "",
    buttonLabel: slide.buttonLabel ?? "",
    buttonUrl: slide.buttonUrl ?? "",
    isActive: slide.isActive,
    startsAt: toLocalInput(slide.startsAt),
    endsAt: toLocalInput(slide.endsAt),
  };
}

function orUndefined(value: string): string | undefined {
  return value.trim() === "" ? undefined : value;
}

/** The part of a shared (Zod) schema this form uses. */
interface Schema<T> {
  safeParse(input: unknown):
    | { success: true; data: T }
    | {
        success: false;
        error: { issues: { code: string; path: PropertyKey[]; message: string }[] };
      };
}

/** Validates with a shared schema, turning its first problem into a plain sentence. */
function parseOrExplain<T>(schema: Schema<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) {
    const issue = result.error.issues[0];
    if (!issue) throw new Error("The slide isn't valid");
    // Cross-field rules already read as sentences; others need the field named.
    const field = issue.path.map(String).join(".");
    throw new Error(
      issue.code === "custom" || !field ? issue.message : `${field}: ${issue.message}`,
    );
  }
  return result.data;
}

export function SlideFormPage() {
  const { id } = useParams<{ id: string }>();
  const isCreate = !id;
  const navigate = useNavigate();

  const [slide, setSlide] = useState<Slide | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (isCreate) return;
    let cancelled = false;

    fetchSlide(id).then(
      (result) => {
        if (!cancelled) {
          setSlide(result);
          setForm(toFormState(result));
        }
      },
      (err: unknown) => {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : "Failed to load slide");
        }
      },
    );

    return () => {
      cancelled = true;
    };
  }, [id, isCreate]);

  function updateField<K extends keyof FormState>(key: K, value: FormState[K]): void {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setSubmitError(null);
    setSaved(false);

    try {
      if (!form.imageUrl) {
        throw new Error("Upload a desktop image for the slide.");
      }
      setSubmitting(true);
      if (isCreate) {
        const input = parseOrExplain(createSlideSchema, {
          imageUrl: form.imageUrl,
          mobileImageUrl: form.mobileImageUrl ?? undefined,
          heading: orUndefined(form.heading),
          text: orUndefined(form.text),
          buttonLabel: orUndefined(form.buttonLabel),
          buttonUrl: orUndefined(form.buttonUrl),
          isActive: form.isActive,
          startsAt: fromLocalInput(form.startsAt),
          endsAt: fromLocalInput(form.endsAt),
        });
        await createSlide(input);
        await navigate("/slides", { state: { message: "Slide created." } });
      } else {
        // An emptied optional field is sent as null (clear it); omitting it
        // would leave the stored value unchanged.
        const input = parseOrExplain(updateSlideSchema, {
          imageUrl: form.imageUrl,
          mobileImageUrl: form.mobileImageUrl,
          heading: orUndefined(form.heading) ?? null,
          text: orUndefined(form.text) ?? null,
          buttonLabel: orUndefined(form.buttonLabel) ?? null,
          buttonUrl: orUndefined(form.buttonUrl) ?? null,
          isActive: form.isActive,
          startsAt: fromLocalInput(form.startsAt) ?? null,
          endsAt: fromLocalInput(form.endsAt) ?? null,
        });
        const updated = await updateSlide(id, input);
        setSlide(updated);
        setForm(toFormState(updated));
        setSaved(true);
      }
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : "Failed to save slide");
    } finally {
      setSubmitting(false);
    }
  }

  if (!isCreate && loadError) {
    return (
      <p role="alert" className="text-sm text-red-600">
        {loadError}
      </p>
    );
  }

  if (!isCreate && !slide) {
    return <p className="text-sm text-gray-500">Loading…</p>;
  }

  return (
    <>
      <PageHeader title={isCreate ? "New slide" : "Edit slide"} />

      <form
        onSubmit={(event) => void handleSubmit(event)}
        className="max-w-2xl rounded-lg border border-gray-200 bg-white p-6 shadow-sm"
      >
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
          <div className="flex flex-col gap-1">
            <ImageUploadField
              id="slide-image"
              label="Desktop image"
              value={form.imageUrl}
              onChange={(url) => updateField("imageUrl", url)}
            />
            <p className="text-xs text-gray-500">Required. Wide: about 1920 × 640 px.</p>
          </div>
          <div className="flex flex-col gap-1">
            <ImageUploadField
              id="slide-mobile-image"
              label="Phone image"
              value={form.mobileImageUrl}
              onChange={(url) => updateField("mobileImageUrl", url)}
            />
            <p className="text-xs text-gray-500">
              Optional. Tall: about 1080 × 1350 px. Phones use the desktop image without one.
            </p>
          </div>

          <div className="sm:col-span-2">
            <Field label="Heading" htmlFor="slide-heading">
              <input
                id="slide-heading"
                type="text"
                value={form.heading}
                onChange={(event) => updateField("heading", event.target.value)}
                maxLength={120}
                className={inputClass}
              />
            </Field>
          </div>
          <div className="sm:col-span-2">
            <Field label="Text" htmlFor="slide-text">
              <textarea
                id="slide-text"
                value={form.text}
                onChange={(event) => updateField("text", event.target.value)}
                maxLength={300}
                rows={2}
                className={inputClass}
              />
            </Field>
          </div>
          <Field label="Button label" htmlFor="slide-button-label">
            <input
              id="slide-button-label"
              type="text"
              value={form.buttonLabel}
              onChange={(event) => updateField("buttonLabel", event.target.value)}
              maxLength={40}
              className={inputClass}
            />
          </Field>
          <Field
            label="Button link"
            htmlFor="slide-button-url"
            hint='A store page like "/products" or a full https:// address.'
          >
            <input
              id="slide-button-url"
              type="text"
              value={form.buttonUrl}
              onChange={(event) => updateField("buttonUrl", event.target.value)}
              placeholder="/products"
              className={inputClass}
            />
          </Field>

          <Field label="Show from" htmlFor="slide-starts-at" hint="Empty: straight away.">
            <input
              id="slide-starts-at"
              type="datetime-local"
              value={form.startsAt}
              onChange={(event) => updateField("startsAt", event.target.value)}
              className={inputClass}
            />
          </Field>
          <Field label="Show until" htmlFor="slide-ends-at" hint="Empty: until switched off.">
            <input
              id="slide-ends-at"
              type="datetime-local"
              value={form.endsAt}
              onChange={(event) => updateField("endsAt", event.target.value)}
              className={inputClass}
            />
          </Field>

          <label className="flex items-center gap-2 text-sm font-medium text-gray-700 sm:col-span-2">
            <input
              type="checkbox"
              checked={form.isActive}
              onChange={(event) => updateField("isActive", event.target.checked)}
              className="h-4 w-4 rounded border-gray-300 text-primary focus:ring-indigo-500"
            />
            Show on the store
          </label>
        </div>

        <div className="mt-6 flex items-center gap-3">
          <Button type="submit" disabled={submitting}>
            {isCreate ? "Create slide" : "Save changes"}
          </Button>
          {saved && <p className="text-sm text-green-600">Saved.</p>}
        </div>
        {submitError && (
          <p role="alert" className="mt-3 text-sm text-red-600">
            {submitError}
          </p>
        )}
      </form>
    </>
  );
}
