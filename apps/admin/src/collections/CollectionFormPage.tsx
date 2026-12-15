import type { Collection, CollectionStatus } from "@kiranabar/types";
import { createCollectionSchema, updateCollectionSchema } from "@kiranabar/validation";
import { useEffect, useState, type FormEvent } from "react";
import { useNavigate, useParams } from "react-router";
import { Button } from "../components/Button";
import { Field } from "../components/Field";
import { ImageUploadField } from "../components/ImageUploadField";
import { PageHeader } from "../components/PageHeader";
import { useCollectionOptions } from "../lib/use-collection-options";
import { inputClass } from "../lib/ui";
import { createCollection, fetchCollection, updateCollection } from "./api";

const STATUS_OPTIONS: CollectionStatus[] = ["DRAFT", "ACTIVE", "ARCHIVED"];

interface FormState {
  name: string;
  slug: string;
  description: string;
  status: CollectionStatus;
  parentId: string;
  imageUrl: string | null;
}

const EMPTY_FORM: FormState = {
  name: "",
  slug: "",
  description: "",
  status: "DRAFT",
  parentId: "",
  imageUrl: null,
};

function toFormState(collection: Collection): FormState {
  return {
    name: collection.name,
    slug: collection.slug,
    description: collection.description ?? "",
    status: collection.status,
    parentId: collection.parentId ?? "",
    imageUrl: collection.imageUrl,
  };
}

function orUndefined(value: string): string | undefined {
  return value.trim() === "" ? undefined : value;
}

export function CollectionFormPage() {
  const { id } = useParams<{ id: string }>();
  const isCreate = !id;
  const navigate = useNavigate();
  const { options: allCollections } = useCollectionOptions();
  const parentOptions = allCollections.filter((collection) => collection.id !== id);

  const [collection, setCollection] = useState<Collection | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (isCreate) return;
    let cancelled = false;

    fetchCollection(id).then(
      (result) => {
        if (!cancelled) {
          setCollection(result);
          setForm(toFormState(result));
        }
      },
      (err: unknown) => {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : "Failed to load collection");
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
    setSubmitting(true);

    try {
      if (isCreate) {
        const input = createCollectionSchema.parse({
          name: form.name,
          slug: form.slug,
          description: orUndefined(form.description),
          status: form.status,
          parentId: orUndefined(form.parentId),
          imageUrl: form.imageUrl ?? undefined,
        });
        const created = await createCollection(input);
        await navigate("/collections", {
          state: { message: `Collection "${created.name}" created.` },
        });
      } else {
        const input = updateCollectionSchema.parse({
          name: form.name,
          slug: form.slug,
          // An emptied optional field is sent as null (clear it); omitting it
          // would leave the stored value unchanged.
          description: orUndefined(form.description) ?? null,
          status: form.status,
          parentId: orUndefined(form.parentId) ?? null,
          imageUrl: form.imageUrl,
        });
        const updated = await updateCollection(id, input);
        setCollection(updated);
        setForm(toFormState(updated));
        setSaved(true);
      }
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : "Failed to save collection");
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

  if (!isCreate && !collection) {
    return <p className="text-sm text-gray-500">Loading…</p>;
  }

  return (
    <>
      <PageHeader title={isCreate ? "New collection" : `Edit ${collection?.name}`} />

      <form
        onSubmit={(event) => void handleSubmit(event)}
        className="max-w-2xl rounded-lg border border-gray-200 bg-white p-6 shadow-sm"
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Name" htmlFor="collection-name" required>
            <input
              id="collection-name"
              type="text"
              value={form.name}
              onChange={(event) => updateField("name", event.target.value)}
              required
              className={inputClass}
            />
          </Field>
          <Field label="Slug" htmlFor="collection-slug" required>
            <input
              id="collection-slug"
              type="text"
              value={form.slug}
              onChange={(event) => updateField("slug", event.target.value)}
              required
              className={inputClass}
            />
          </Field>
          <div className="sm:col-span-2">
            <Field label="Description" htmlFor="collection-description">
              <textarea
                id="collection-description"
                value={form.description}
                onChange={(event) => updateField("description", event.target.value)}
                rows={3}
                className={inputClass}
              />
            </Field>
          </div>
          <div className="sm:col-span-2">
            <ImageUploadField
              id="collection-image"
              label="Image"
              value={form.imageUrl}
              onChange={(url) => updateField("imageUrl", url)}
            />
          </div>
          <Field label="Status" htmlFor="collection-status-field">
            <select
              id="collection-status-field"
              value={form.status}
              onChange={(event) => updateField("status", event.target.value as CollectionStatus)}
              className={inputClass}
            >
              {STATUS_OPTIONS.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Parent collection" htmlFor="collection-parent">
            <select
              id="collection-parent"
              value={form.parentId}
              onChange={(event) => updateField("parentId", event.target.value)}
              className={inputClass}
            >
              <option value="">None</option>
              {parentOptions.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.name}
                </option>
              ))}
            </select>
          </Field>
        </div>

        <div className="mt-6 flex items-center gap-3">
          <Button type="submit" disabled={submitting}>
            {isCreate ? "Create collection" : "Save changes"}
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
