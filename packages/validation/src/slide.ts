import { z } from "zod";
import { imageUrlSchema } from "./collection";

/** A page on the store ("/collections/rings") or an http(s) URL; not "//host" or other schemes. */
const buttonUrlSchema = z
  .string()
  .trim()
  .max(2000)
  .regex(
    /^(\/(?!\/)\S*|https?:\/\/\S+)$/,
    'Must be a store path like "/products" or an http(s) URL',
  );

const isoDateTime = z.iso.datetime({ offset: true });

const slideFields = {
  /** The wide (desktop) image; also used on phones when there's no phone image. */
  imageUrl: imageUrlSchema,
  /** A taller image for phones, so wide artwork isn't cropped badly. */
  mobileImageUrl: imageUrlSchema,
  heading: z.string().trim().min(1).max(120),
  text: z.string().trim().min(1).max(300),
  buttonLabel: z.string().trim().min(1).max(40),
  buttonUrl: buttonUrlSchema,
  isActive: z.boolean(),
  /** Shown from this moment; none means straight away. */
  startsAt: isoDateTime,
  /** Hidden from this moment; none means until switched off. */
  endsAt: isoDateTime,
};

type SlideRuleInput = {
  buttonLabel?: string | null;
  buttonUrl?: string | null;
  startsAt?: string | null;
  endsAt?: string | null;
};

/** Rules across fields. The API re-checks them against the stored slide for partial updates. */
export function slideRuleViolation(
  slide: SlideRuleInput,
): { path: string; message: string } | null {
  if (!slide.buttonLabel !== !slide.buttonUrl) {
    return { path: "buttonUrl", message: "A button needs both a label and a link" };
  }
  if (slide.startsAt && slide.endsAt && new Date(slide.endsAt) <= new Date(slide.startsAt)) {
    return { path: "endsAt", message: "The end date must be after the start date" };
  }
  return null;
}

export const createSlideSchema = z
  .object({
    imageUrl: slideFields.imageUrl,
    mobileImageUrl: slideFields.mobileImageUrl.optional(),
    heading: slideFields.heading.optional(),
    text: slideFields.text.optional(),
    buttonLabel: slideFields.buttonLabel.optional(),
    buttonUrl: slideFields.buttonUrl.optional(),
    isActive: slideFields.isActive.default(true),
    startsAt: slideFields.startsAt.optional(),
    endsAt: slideFields.endsAt.optional(),
  })
  .superRefine((slide, ctx) => {
    const violation = slideRuleViolation(slide);
    if (violation)
      ctx.addIssue({ code: "custom", path: [violation.path], message: violation.message });
  });
export type CreateSlideInput = z.infer<typeof createSlideSchema>;

/**
 * Field by field rather than a partial of create (which would keep
 * isActive's default and switch a hidden slide back on). `null` clears an
 * optional field; the main image can be replaced but not removed.
 */
export const updateSlideSchema = z.object({
  imageUrl: slideFields.imageUrl.optional(),
  mobileImageUrl: slideFields.mobileImageUrl.nullable().optional(),
  heading: slideFields.heading.nullable().optional(),
  text: slideFields.text.nullable().optional(),
  buttonLabel: slideFields.buttonLabel.nullable().optional(),
  buttonUrl: slideFields.buttonUrl.nullable().optional(),
  isActive: slideFields.isActive.optional(),
  startsAt: slideFields.startsAt.nullable().optional(),
  endsAt: slideFields.endsAt.nullable().optional(),
});
export type UpdateSlideInput = z.infer<typeof updateSlideSchema>;

/** Every slide's id, in the new display order. */
export const reorderSlidesSchema = z.object({
  ids: z
    .array(z.uuid())
    .min(1)
    .refine((ids) => new Set(ids).size === ids.length, "Each slide may appear only once"),
});
export type ReorderSlidesInput = z.infer<typeof reorderSlidesSchema>;
