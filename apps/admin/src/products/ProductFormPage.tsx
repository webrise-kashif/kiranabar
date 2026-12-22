import type { Product, ProductStatus } from "@kiranabar/types";
import { createProductSchema, STORE_CURRENCY, updateProductSchema } from "@kiranabar/validation";
import { useEffect, useState, type FormEvent } from "react";
import { useNavigate, useParams } from "react-router";
import { Button } from "../components/Button";
import { Field } from "../components/Field";
import { MoneyInput } from "../components/MoneyInput";
import { ImageUploadField } from "../components/ImageUploadField";
import { PageHeader } from "../components/PageHeader";
import { Toast } from "../components/Toast";
import { useCollectionOptions } from "../lib/use-collection-options";
import { useFlashMessage } from "../lib/use-flash-message";
import { inputClass } from "../lib/ui";
import { createProduct, fetchProduct, updateProduct } from "./api";
import { ProductImagesEditor } from "./ProductImagesEditor";
import { ProductVideoField } from "./ProductVideoField";
import { ProductInventoryEditor } from "./ProductInventoryEditor";
import { ProductVariantsEditor } from "./ProductVariantsEditor";

const STATUS_OPTIONS: ProductStatus[] = ["DRAFT", "ACTIVE", "ARCHIVED"];

interface FormState {
  name: string;
  slug: string;
  description: string;
  sku: string;
  price: string;
  salePrice: string;
  status: ProductStatus;
  collectionId: string;
  initialQuantity: string;
}

const EMPTY_FORM: FormState = {
  name: "",
  slug: "",
  description: "",
  sku: "",
  price: "",
  salePrice: "",
  status: "DRAFT",
  collectionId: "",
  initialQuantity: "0",
};

function toFormState(product: Product): FormState {
  return {
    name: product.name,
    slug: product.slug,
    description: product.description ?? "",
    sku: product.sku,
    price: product.price,
    salePrice: product.salePrice ?? "",
    status: product.status,
    collectionId: product.collectionId ?? "",
    initialQuantity: "0",
  };
}

function orUndefined(value: string): string | undefined {
  return value.trim() === "" ? undefined : value;
}

export function ProductFormPage() {
  const { id } = useParams<{ id: string }>();
  const isCreate = !id;
  const flashMessage = useFlashMessage();
  const [dismissedFlash, setDismissedFlash] = useState<string | null>(null);
  const navigate = useNavigate();
  const { options: collections } = useCollectionOptions();

  const [product, setProduct] = useState<Product | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [saved, setSaved] = useState(false);
  // Create only: becomes the new product's primary photo. An existing
  // product's photos are managed in ProductImagesEditor below the form.
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  // Create only, likewise: an existing product's video is saved on its own,
  // in the "Video and images" section.
  const [videoUrl, setVideoUrl] = useState<string | null>(null);

  useEffect(() => {
    if (isCreate) return;
    let cancelled = false;

    fetchProduct(id).then(
      (result) => {
        if (!cancelled) {
          setProduct(result);
          setForm(toFormState(result));
        }
      },
      (err: unknown) => {
        if (!cancelled) setLoadError(err instanceof Error ? err.message : "Failed to load product");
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
        const input = createProductSchema.parse({
          name: form.name,
          slug: form.slug,
          description: orUndefined(form.description),
          sku: form.sku,
          price: form.price,
          salePrice: orUndefined(form.salePrice),
          currency: STORE_CURRENCY,
          status: form.status,
          collectionId: orUndefined(form.collectionId),
          videoUrl: videoUrl ?? undefined,
          initialQuantity: form.initialQuantity,
          images: imageUrl ? [{ url: imageUrl, isPrimary: true }] : undefined,
        });
        const created = await createProduct(input);
        // Straight to the new product's page: images, stock, and variants
        // can only be added once it exists, and are managed there.
        await navigate(`/products/${created.id}`, {
          state: {
            message: `Product "${created.name}" created. Add images, stock, and variants below.`,
          },
        });
      } else {
        const input = updateProductSchema.parse({
          name: form.name,
          slug: form.slug,
          // An emptied optional field is sent as null (clear it); omitting it
          // would leave the stored value unchanged.
          description: orUndefined(form.description) ?? null,
          sku: form.sku,
          price: form.price,
          salePrice: orUndefined(form.salePrice) ?? null,
          currency: STORE_CURRENCY,
          status: form.status,
          collectionId: orUndefined(form.collectionId) ?? null,
        });
        const updated = await updateProduct(id, input);
        setProduct(updated);
        setForm(toFormState(updated));
        setSaved(true);
      }
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : "Failed to save product");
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

  if (!isCreate && !product) {
    return <p className="text-sm text-gray-500">Loading…</p>;
  }

  return (
    <>
      <PageHeader title={isCreate ? "New product" : `Edit ${product?.name}`} />
      {flashMessage && flashMessage !== dismissedFlash && (
        <Toast message={flashMessage} onClose={() => setDismissedFlash(flashMessage)} />
      )}

      <form
        onSubmit={(event) => void handleSubmit(event)}
        className="max-w-2xl rounded-lg border border-gray-200 bg-white p-6 shadow-sm"
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Name" htmlFor="product-name" required>
            <input
              id="product-name"
              type="text"
              value={form.name}
              onChange={(event) => updateField("name", event.target.value)}
              required
              className={inputClass}
            />
          </Field>
          <Field label="Slug" htmlFor="product-slug" required>
            <input
              id="product-slug"
              type="text"
              value={form.slug}
              onChange={(event) => updateField("slug", event.target.value)}
              required
              className={inputClass}
            />
          </Field>
          <div className="sm:col-span-2">
            <Field
              label="Description"
              htmlFor="product-description"
              hint="**bold**, *italic*, a line starting with - for a bullet, 1. for a numbered item, # for a heading. Leave a blank line between paragraphs."
            >
              <textarea
                id="product-description"
                value={form.description}
                onChange={(event) => updateField("description", event.target.value)}
                rows={6}
                className={inputClass}
              />
            </Field>
          </div>
          <div className="sm:col-span-2">
            <Field label="SKU" htmlFor="product-sku" required>
              <input
                id="product-sku"
                type="text"
                value={form.sku}
                onChange={(event) => updateField("sku", event.target.value)}
                required
                className={inputClass}
              />
            </Field>
          </div>
          <Field label="Price" htmlFor="product-price" required>
            <MoneyInput
              id="product-price"
              value={form.price}
              onChange={(value) => updateField("price", value)}
              placeholder="1500"
              required
            />
          </Field>
          <Field label="Sale price" htmlFor="product-sale-price">
            <MoneyInput
              id="product-sale-price"
              value={form.salePrice}
              onChange={(value) => updateField("salePrice", value)}
              placeholder="1200"
            />
          </Field>
          {/* The store sells in one currency (see STORE_CURRENCY) -- a note under
              the prices, not a field, so nothing looks editable that isn't. */}
          <p className="-mt-2 text-sm text-gray-500 sm:col-span-2">
            Prices are in {STORE_CURRENCY}.
          </p>
          <Field label="Status" htmlFor="product-status">
            <select
              id="product-status"
              value={form.status}
              onChange={(event) => updateField("status", event.target.value as ProductStatus)}
              className={inputClass}
            >
              {STATUS_OPTIONS.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Collection" htmlFor="product-collection">
            <select
              id="product-collection"
              value={form.collectionId}
              onChange={(event) => updateField("collectionId", event.target.value)}
              className={inputClass}
            >
              <option value="">None</option>
              {collections.map((collection) => (
                <option key={collection.id} value={collection.id}>
                  {collection.name}
                </option>
              ))}
            </select>
          </Field>
          {isCreate && (
            <Field label="Initial quantity" htmlFor="product-initial-quantity">
              <input
                id="product-initial-quantity"
                type="number"
                min={0}
                value={form.initialQuantity}
                onChange={(event) => updateField("initialQuantity", event.target.value)}
                className={inputClass}
              />
            </Field>
          )}
          {isCreate && (
            <div className="flex flex-col gap-2 sm:col-span-2">
              <span className="text-sm font-medium text-gray-700">Video</span>
              <ProductVideoField value={videoUrl} onChange={setVideoUrl} />
            </div>
          )}
          {isCreate && (
            <div className="sm:col-span-2">
              <ImageUploadField
                id="product-image"
                label="Image"
                value={imageUrl}
                onChange={setImageUrl}
              />
            </div>
          )}
        </div>

        <div className="mt-6 flex items-center gap-3">
          <Button type="submit" disabled={submitting}>
            {isCreate ? "Create product" : "Save changes"}
          </Button>
          {saved && <p className="text-sm text-green-600">Saved.</p>}
        </div>
        {submitError && (
          <p role="alert" className="mt-3 text-sm text-red-600">
            {submitError}
          </p>
        )}
      </form>

      {product && (
        <div className="mt-6 flex max-w-2xl flex-col gap-6">
          <section className="rounded-lg border border-gray-200 bg-white p-6 shadow-sm">
            <h3 className="mb-4 text-sm font-semibold text-gray-900">Video and images</h3>
            <h4 className="mb-3 text-xs font-semibold tracking-wide text-gray-500 uppercase">
              Video
            </h4>
            <ProductVideoField
              value={product.videoUrl}
              onChange={async (url) => {
                setProduct(await updateProduct(product.id, { videoUrl: url }));
              }}
            />
            <div className="mt-6 border-t border-gray-100 pt-6">
              <ProductImagesEditor
                productId={product.id}
                images={product.images}
                onChange={() => {
                  void fetchProduct(product.id).then(setProduct);
                }}
              />
            </div>
          </section>
          <ProductInventoryEditor productId={product.id} />
          <ProductVariantsEditor
            productId={product.id}
            variants={product.variants}
            onChange={() => {
              void fetchProduct(product.id).then(setProduct);
            }}
          />
        </div>
      )}
    </>
  );
}
