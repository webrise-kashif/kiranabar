import type { Slide } from "@kiranabar/types";
import type { Slide as PrismaSlide } from "@prisma/client";

export function toSlide(slide: PrismaSlide): Slide {
  return {
    id: slide.id,
    imageUrl: slide.imageUrl,
    mobileImageUrl: slide.mobileImageUrl,
    heading: slide.heading,
    text: slide.text,
    buttonLabel: slide.buttonLabel,
    buttonUrl: slide.buttonUrl,
    position: slide.position,
    isActive: slide.isActive,
    startsAt: slide.startsAt?.toISOString() ?? null,
    endsAt: slide.endsAt?.toISOString() ?? null,
    createdAt: slide.createdAt.toISOString(),
    updatedAt: slide.updatedAt.toISOString(),
  };
}
