import { z } from "zod";
import { paginationQuerySchema } from "./pagination";

export const collectionStatusSchema = z.enum(["DRAFT", "ACTIVE", "ARCHIVED"]);

export const slugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(1, "Slug is required")
  .max(200)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Slug must be lowercase letters, numbers, and hyphens only");

/** An image URL (a collection's or a slide's) -- typically one from POST /uploads/images. */
export const imageUrlSchema = z
  .string()
  .trim()
  .max(2000)
  .regex(/^https?:\/\/\S+$/, "Must be an http(s) URL");

export const createCollectionSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(200),
  slug: slugSchema,
  description: z.string().trim().max(2000).optional(),
  status: collectionStatusSchema.default("DRAFT"),
  parentId: z.string().uuid().optional(),
  imageUrl: imageUrlSchema.optional(),
});
export type CreateCollectionInput = z.infer<typeof createCollectionSchema>;

/**
 * Written out field by field rather than `createCollectionSchema.partial()`:
 * in Zod 4 a partial keeps create's `.default("DRAFT")` on `status`, so an
 * update that didn't mention status (e.g. a rename) silently reset an
 * ACTIVE collection to DRAFT. `null` clears an optional field (description,
 * imageUrl);
 * `parentId: null` moves the collection to the top level.
 */
export const updateCollectionSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(200).optional(),
  slug: slugSchema.optional(),
  description: z.string().trim().max(2000).nullable().optional(),
  status: collectionStatusSchema.optional(),
  parentId: z.string().uuid().nullable().optional(),
  imageUrl: imageUrlSchema.nullable().optional(),
});
export type UpdateCollectionInput = z.infer<typeof updateCollectionSchema>;

export const collectionQuerySchema = paginationQuerySchema.extend({
  parentId: z.string().uuid().optional(),
  status: collectionStatusSchema.optional(),
});
export type CollectionQuery = z.infer<typeof collectionQuerySchema>;
