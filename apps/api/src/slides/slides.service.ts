import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import type { Slide } from "@kiranabar/types";
import {
  slideRuleViolation,
  type CreateSlideInput,
  type UpdateSlideInput,
} from "@kiranabar/validation";
import type { Prisma, Slide as PrismaSlide } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { toSlide } from "./slide.mapper";

const DISPLAY_ORDER: Prisma.SlideOrderByWithRelationInput[] = [
  { position: "asc" },
  { createdAt: "asc" },
];

@Injectable()
export class SlidesService {
  constructor(private readonly prisma: PrismaService) {}

  /** What shoppers see: switched-on slides whose optional dates include `now`. */
  async listLive(now: Date = new Date()): Promise<Slide[]> {
    const slides = await this.prisma.slide.findMany({
      where: {
        isActive: true,
        AND: [
          { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
          { OR: [{ endsAt: null }, { endsAt: { gt: now } }] },
        ],
      },
      orderBy: DISPLAY_ORDER,
    });
    return slides.map(toSlide);
  }

  /** Every slide, hidden and scheduled ones included, for managing them. */
  async listAll(): Promise<Slide[]> {
    const slides = await this.prisma.slide.findMany({ orderBy: DISPLAY_ORDER });
    return slides.map(toSlide);
  }

  async findOne(id: string): Promise<Slide> {
    return toSlide(await this.findExisting(id));
  }

  /** A new slide goes after the last one. */
  async create(input: CreateSlideInput): Promise<Slide> {
    const { _max } = await this.prisma.slide.aggregate({ _max: { position: true } });
    const { startsAt, endsAt, ...fields } = input;
    const slide = await this.prisma.slide.create({
      data: {
        ...fields,
        startsAt: startsAt ? new Date(startsAt) : null,
        endsAt: endsAt ? new Date(endsAt) : null,
        position: (_max.position ?? -1) + 1,
      },
    });
    return toSlide(slide);
  }

  /** The cross-field rules are checked against the slide as it will be after the change. */
  async update(id: string, input: UpdateSlideInput): Promise<Slide> {
    const existing = await this.findExisting(id);
    const violation = slideRuleViolation({
      buttonLabel: input.buttonLabel === undefined ? existing.buttonLabel : input.buttonLabel,
      buttonUrl: input.buttonUrl === undefined ? existing.buttonUrl : input.buttonUrl,
      startsAt: input.startsAt === undefined ? existing.startsAt?.toISOString() : input.startsAt,
      endsAt: input.endsAt === undefined ? existing.endsAt?.toISOString() : input.endsAt,
    });
    if (violation) {
      throw new BadRequestException(violation.message);
    }

    const slide = await this.prisma.slide.update({ where: { id }, data: toData(input) });
    return toSlide(slide);
  }

  /** `ids` is every slide, in the new display order. */
  async reorder(ids: string[]): Promise<Slide[]> {
    await this.prisma.$transaction(async (tx) => {
      const existing = await tx.slide.findMany({ select: { id: true } });
      const known = new Set(existing.map((slide) => slide.id));
      if (ids.length !== known.size || !ids.every((id) => known.has(id))) {
        throw new BadRequestException("The new order must list every slide exactly once");
      }
      for (const [position, id] of ids.entries()) {
        await tx.slide.update({ where: { id }, data: { position } });
      }
    });
    return this.listAll();
  }

  async remove(id: string): Promise<void> {
    await this.findExisting(id);
    await this.prisma.slide.delete({ where: { id } });
  }

  private async findExisting(id: string): Promise<PrismaSlide> {
    const slide = await this.prisma.slide.findUnique({ where: { id } });
    if (!slide) {
      throw new NotFoundException("Slide not found");
    }
    return slide;
  }
}

/** Input fields as Prisma data: ISO date strings become Dates; absent fields stay absent. */
function toData(input: UpdateSlideInput): Prisma.SlideUpdateInput {
  const { startsAt, endsAt, ...rest } = input;
  return {
    ...rest,
    ...(startsAt !== undefined ? { startsAt: startsAt && new Date(startsAt) } : {}),
    ...(endsAt !== undefined ? { endsAt: endsAt && new Date(endsAt) } : {}),
  };
}
