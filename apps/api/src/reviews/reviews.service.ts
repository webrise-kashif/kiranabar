import { ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import type {
  AdminReview,
  MyReview,
  PaginatedResult,
  ProductReviews,
  Review,
  ReviewSummary,
} from "@kiranabar/types";
import type {
  AdminReviewQuery,
  ModerateReviewInput,
  ReviewQuery,
  WriteReviewInput,
} from "@kiranabar/validation";
import type { Prisma } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { roundAverage } from "./ratings";
import { ADMIN_REVIEW_INCLUDE, toAdminReview, toOwnReview, toReview } from "./review.mapper";

const REVIEW_ORDER: Record<ReviewQuery["sort"], Prisma.ReviewOrderByWithRelationInput[]> = {
  newest: [{ createdAt: "desc" }, { id: "desc" }],
  highest: [{ rating: "desc" }, { createdAt: "desc" }, { id: "desc" }],
  lowest: [{ rating: "asc" }, { createdAt: "desc" }, { id: "desc" }],
};

/**
 * "Jane D." from a delivery name like "Jane Doe": first name and last
 * initial, so a review never shows someone's full name unless they type it.
 */
function suggestName(recipientName: string): string | null {
  const words = recipientName.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return null;
  const [first] = words;
  if (words.length === 1) return first!.slice(0, 40);
  const lastInitial = words.at(-1)!.charAt(0).toUpperCase();
  return `${first!.slice(0, 36)} ${lastInitial}.`;
}

/**
 * Product reviews. Only a customer with a DELIVERED order containing the
 * product may review it -- one review each, which they can rewrite or
 * delete. Staff can hide a review (hidden ones are left out of everything
 * shoppers see, ratings included), reply publicly, or delete it.
 */
@Injectable()
export class ReviewsService {
  constructor(private readonly prisma: PrismaService) {}

  /** A product as shoppers can see it (ACTIVE), by id or slug. */
  private async visibleProductId(idOrSlug: string): Promise<string> {
    const product = await this.prisma.product.findFirst({
      where: { OR: [{ id: idOrSlug }, { slug: idOrSlug }], status: "ACTIVE" },
      select: { id: true },
    });
    if (!product) {
      throw new NotFoundException("Product not found");
    }
    return product.id;
  }

  /** The caller's latest delivered order line for the product, if any. */
  private deliveredLine(userId: string, productId: string) {
    return this.prisma.orderItem.findFirst({
      where: { productId, order: { userId, status: "DELIVERED" } },
      select: { order: { select: { shippingRecipientName: true } } },
      orderBy: { createdAt: "desc" },
    });
  }

  async findMine(userId: string, idOrSlug: string): Promise<MyReview> {
    const productId = await this.visibleProductId(idOrSlug);
    const [review, line] = await Promise.all([
      this.prisma.review.findUnique({ where: { productId_userId: { productId, userId } } }),
      this.deliveredLine(userId, productId),
    ]);
    return {
      canReview: line !== null,
      review: review ? toOwnReview(review) : null,
      suggestedName: line ? suggestName(line.order.shippingRecipientName) : null,
    };
  }

  async writeMine(userId: string, idOrSlug: string, input: WriteReviewInput): Promise<Review> {
    const productId = await this.visibleProductId(idOrSlug);
    if (!(await this.deliveredLine(userId, productId))) {
      throw new ForbiddenException("Only customers who've received this product can review it");
    }

    // A rewrite replaces the whole review (what it leaves out is cleared),
    // but never its status: a review staff hid stays hidden.
    const content = {
      rating: input.rating,
      authorName: input.authorName,
      title: input.title ?? null,
      body: input.body ?? null,
    };
    const review = await this.prisma.review.upsert({
      where: { productId_userId: { productId, userId } },
      create: { productId, userId, ...content },
      update: content,
    });
    return toReview(review);
  }

  async removeMine(userId: string, idOrSlug: string): Promise<void> {
    const productId = await this.visibleProductId(idOrSlug);
    const { count } = await this.prisma.review.deleteMany({ where: { productId, userId } });
    if (count === 0) {
      throw new NotFoundException("You haven't reviewed this product");
    }
  }

  async listForProduct(idOrSlug: string, query: ReviewQuery): Promise<ProductReviews> {
    const productId = await this.visibleProductId(idOrSlug);
    const where = { productId, status: "VISIBLE" } as const;
    const { page, pageSize, sort } = query;

    const [items, total, summary] = await Promise.all([
      this.prisma.review.findMany({
        where,
        orderBy: REVIEW_ORDER[sort],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.review.count({ where }),
      this.summary(productId),
    ]);
    return { items: items.map(toReview), total, page, pageSize, summary };
  }

  private async summary(productId: string): Promise<ReviewSummary> {
    const groups = await this.prisma.review.groupBy({
      by: ["rating"],
      where: { productId, status: "VISIBLE" },
      _count: { _all: true },
    });
    const breakdown: ReviewSummary["breakdown"] = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    let count = 0;
    let stars = 0;
    for (const group of groups) {
      breakdown[group.rating as keyof typeof breakdown] = group._count._all;
      count += group._count._all;
      stars += group.rating * group._count._all;
    }
    return { average: count === 0 ? null : roundAverage(stars / count), count, breakdown };
  }

  async listAll(query: AdminReviewQuery): Promise<PaginatedResult<AdminReview>> {
    const { page, pageSize, status, rating, productId } = query;
    const where: Prisma.ReviewWhereInput = {
      ...(status ? { status } : {}),
      ...(rating ? { rating } : {}),
      ...(productId ? { productId } : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.review.findMany({
        where,
        include: ADMIN_REVIEW_INCLUDE,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.review.count({ where }),
    ]);
    return { items: items.map(toAdminReview), total, page, pageSize };
  }

  async moderate(id: string, input: ModerateReviewInput): Promise<AdminReview> {
    const existing = await this.prisma.review.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException("Review not found");
    }

    const data: Prisma.ReviewUpdateInput = {
      ...(input.status ? { status: input.status } : {}),
      ...(input.reply !== undefined
        ? { reply: input.reply, repliedAt: input.reply === null ? null : new Date() }
        : {}),
    };
    const review = await this.prisma.review.update({
      where: { id },
      data,
      include: ADMIN_REVIEW_INCLUDE,
    });
    return toAdminReview(review);
  }

  async remove(id: string): Promise<void> {
    const { count } = await this.prisma.review.deleteMany({ where: { id } });
    if (count === 0) {
      throw new NotFoundException("Review not found");
    }
  }
}
