import { z } from "zod";
import { paginationQuerySchema } from "./pagination";
import { slugSchema } from "./collection";

export const productStatusSchema = z.enum(["DRAFT", "ACTIVE", "ARCHIVED"]);

/** Decimal amounts travel as strings end-to-end -- never a JS number -- to avoid floating-point money. */
export const decimalStringSchema = z
  .string()
  .regex(/^\d+(\.\d{1,2})?$/, "Must be a decimal amount with up to 2 decimal places");

/**
 * The MVP sells in a single currency (multi-currency is out of scope -- see
 * docs/requirements.md). Products and variants still carry a `currency`
 * column, but only this value is accepted, so a cart can never mix
 * currencies.
 */
export const STORE_CURRENCY = "PKR";

const currencySchema = z
  .string()
  .trim()
  .toUpperCase()
  // Explicit `: boolean` keeps the output type `string` (TS would otherwise
  // infer a type predicate and narrow it to the literal "PKR").
  .refine((currency): boolean => currency === STORE_CURRENCY, {
    message: `Only ${STORE_CURRENCY} is supported`,
  });

export const createProductImageSchema = z.object({
  url: z.string().url("Must be a valid URL"),
  altText: z.string().trim().max(300).optional(),
  position: z.coerce.number().int().min(0).optional(),
  isPrimary: z.coerce.boolean().optional(),
  /** When set, this photo is specific to one of the product's variants. */
  variantId: z.string().uuid().optional(),
});
export type CreateProductImageInput = z.infer<typeof createProductImageSchema>;

export const updateProductImageSchema = createProductImageSchema.partial().extend({
  altText: z.string().trim().max(300).nullable().optional(),
  /** `null` moves the photo back to the product's general gallery. */
  variantId: z.string().uuid().nullable().optional(),
});
export type UpdateProductImageInput = z.infer<typeof updateProductImageSchema>;

const YOUTUBE_HOSTS = new Set([
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "youtu.be",
  "www.youtube-nocookie.com",
]);
const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;

/**
 * An http(s) link's parts. A regex rather than `URL`, which this package
 * can't count on in every client (React Native's is incomplete).
 */
function linkParts(link: string): { host: string; path: string; query: string } | null {
  const match = /^https?:\/\/([^/?#]+)([^?#]*)(\?[^#]*)?(#.*)?$/i.exec(link);
  if (!match) return null;
  return { host: match[1]!.toLowerCase(), path: match[2] ?? "", query: match[3] ?? "" };
}

/**
 * The video in a YouTube link (watch, youtu.be, shorts, or embed), or null
 * for anything else -- e.g. to build the player's address from a link staff
 * pasted.
 */
export function youtubeVideoId(link: string): string | null {
  const parts = linkParts(link);
  if (!parts || !YOUTUBE_HOSTS.has(parts.host)) return null;
  const [first, second] = parts.path.split("/").filter(Boolean);
  const id =
    parts.host === "youtu.be"
      ? first
      : first === "watch"
        ? /[?&]v=([^&]*)/.exec(parts.query)?.[1]
        : first === "shorts" || first === "embed"
          ? second
          : undefined;
  return id && YOUTUBE_ID.test(id) ? id : null;
}

/** A video file browsers play: an MP4 or WebM, as POST /uploads/videos stores them. */
function isVideoFile(link: string): boolean {
  const parts = linkParts(link);
  return parts !== null && /\.(mp4|webm)$/i.test(parts.path);
}

/** A product's one video: a YouTube link, or an uploaded video file. */
export const productVideoUrlSchema = z
  .string()
  .trim()
  .max(2000)
  .refine((link) => youtubeVideoId(link) !== null || isVideoFile(link), {
    message: "Paste a YouTube link, or upload an MP4 or WebM video",
  });

export const createProductSchema = z
  .object({
    name: z.string().trim().min(1, "Name is required").max(200),
    slug: slugSchema,
    description: z.string().trim().max(5000).optional(),
    sku: z.string().trim().min(1, "SKU is required").max(64),
    price: decimalStringSchema,
    salePrice: decimalStringSchema.optional(),
    currency: currencySchema.default(STORE_CURRENCY),
    status: productStatusSchema.default("DRAFT"),
    collectionId: z.string().uuid().optional(),
    images: z.array(createProductImageSchema).max(20).optional(),
    videoUrl: productVideoUrlSchema.optional(),
    /** Starting `quantityAvailable`; reserved always starts at 0 -- nothing can be reserved before the product exists. */
    initialQuantity: z.coerce.number().int().min(0).default(0),
  })
  .refine((data) => !data.salePrice || Number(data.salePrice) < Number(data.price), {
    message: "salePrice must be less than price",
    path: ["salePrice"],
  });
export type CreateProductInput = z.infer<typeof createProductSchema>;

export const updateProductSchema = z
  .object({
    name: z.string().trim().min(1, "Name is required").max(200).optional(),
    slug: slugSchema.optional(),
    description: z.string().trim().max(5000).nullable().optional(),
    sku: z.string().trim().min(1, "SKU is required").max(64).optional(),
    price: decimalStringSchema.optional(),
    salePrice: decimalStringSchema.nullable().optional(),
    currency: currencySchema.optional(),
    status: productStatusSchema.optional(),
    collectionId: z.string().uuid().nullable().optional(),
    /** `null` removes the video. */
    videoUrl: productVideoUrlSchema.nullable().optional(),
  })
  .refine((data) => !data.salePrice || !data.price || Number(data.salePrice) < Number(data.price), {
    message: "salePrice must be less than price",
    path: ["salePrice"],
  });
export type UpdateProductInput = z.infer<typeof updateProductSchema>;

/** e.g. `{ color: "Red", size: "M" }` -- plain key/value strings, 1-10 entries. See docs/database.md's "Product variants". */
export const productVariantAttributesSchema = z
  .record(z.string().trim().min(1).max(50), z.string().trim().min(1).max(100))
  .refine((attributes) => Object.keys(attributes).length > 0, {
    message: "At least one attribute is required",
  })
  .refine((attributes) => Object.keys(attributes).length <= 10, {
    message: "At most 10 attributes are allowed",
  });

export const createProductVariantSchema = z
  .object({
    sku: z.string().trim().min(1, "SKU is required").max(64),
    price: decimalStringSchema,
    salePrice: decimalStringSchema.optional(),
    currency: currencySchema.default(STORE_CURRENCY),
    attributes: productVariantAttributesSchema,
    status: productStatusSchema.default("ACTIVE"),
    /** Starting `quantityAvailable`; reserved always starts at 0. */
    initialQuantity: z.coerce.number().int().min(0).default(0),
  })
  .refine((data) => !data.salePrice || Number(data.salePrice) < Number(data.price), {
    message: "salePrice must be less than price",
    path: ["salePrice"],
  });
export type CreateProductVariantInput = z.infer<typeof createProductVariantSchema>;

export const updateProductVariantSchema = z
  .object({
    sku: z.string().trim().min(1, "SKU is required").max(64).optional(),
    price: decimalStringSchema.optional(),
    salePrice: decimalStringSchema.nullable().optional(),
    currency: currencySchema.optional(),
    attributes: productVariantAttributesSchema.optional(),
    status: productStatusSchema.optional(),
  })
  .refine((data) => !data.salePrice || !data.price || Number(data.salePrice) < Number(data.price), {
    message: "salePrice must be less than price",
    path: ["salePrice"],
  });
export type UpdateProductVariantInput = z.infer<typeof updateProductVariantSchema>;

export const productQuerySchema = paginationQuerySchema.extend({
  collectionId: z.string().uuid().optional(),
  status: productStatusSchema.optional(),
  search: z.string().trim().min(1).max(200).optional(),
  /** Only products with a sale price, on the product or one of its variants. */
  onSale: z.stringbool().optional(),
  /** Only products added recently (the API decides how recent). */
  newArrivals: z.stringbool().optional(),
  /** Staff only: on-sale products at or below the low-stock level (a variant counts on its own). */
  stock: z.enum(["low"]).optional(),
});
export type ProductQuery = z.infer<typeof productQuerySchema>;

export const adjustInventorySchema = z.object({
  quantityAvailable: z.coerce.number().int().min(0).optional(),
  quantityReserved: z.coerce.number().int().min(0).optional(),
  /** Required -- the optimistic-concurrency guard against Inventory.version. See docs/database.md. */
  version: z.coerce.number().int().min(0),
});
export type AdjustInventoryInput = z.infer<typeof adjustInventorySchema>;
