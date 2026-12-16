import { ForbiddenException, NotFoundException } from "@nestjs/common";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PrismaService } from "../prisma/prisma.service";
import { ratingsByProduct } from "./ratings";
import { ReviewsService } from "./reviews.service";

const PRODUCT = { id: "p1" };

function row(overrides: Record<string, unknown> = {}) {
  return {
    id: "r1",
    productId: "p1",
    userId: "u1",
    rating: 4,
    title: null,
    body: null,
    authorName: "Jane D.",
    status: "VISIBLE",
    reply: null,
    repliedAt: null,
    createdAt: new Date("2026-12-01T00:00:00.000Z"),
    updatedAt: new Date("2026-12-01T00:00:00.000Z"),
    ...overrides,
  };
}

function buildPrismaMock() {
  return {
    product: { findFirst: vi.fn().mockResolvedValue(PRODUCT) },
    orderItem: { findFirst: vi.fn().mockResolvedValue(null) },
    review: {
      findMany: vi.fn().mockResolvedValue([]),
      findUnique: vi.fn().mockResolvedValue(null),
      count: vi.fn().mockResolvedValue(0),
      groupBy: vi.fn().mockResolvedValue([]),
      upsert: vi.fn().mockResolvedValue(row()),
      update: vi.fn().mockResolvedValue(row()),
      deleteMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
  };
}

/** An order line for the product, in a delivered order to `recipientName`. */
const delivered = (recipientName: string) => ({ order: { shippingRecipientName: recipientName } });

describe("ReviewsService", () => {
  let prisma: ReturnType<typeof buildPrismaMock>;
  let service: ReviewsService;

  beforeEach(() => {
    prisma = buildPrismaMock();
    service = new ReviewsService(prisma as unknown as PrismaService);
  });

  describe("findMine", () => {
    it.each([
      ["Jane Doe", "Jane D."],
      ["Ali", "Ali"],
      ["  Muhammad   kashif  khan ", "Muhammad K."],
    ])("suggests %j as %j: first name and last initial", async (recipient, suggested) => {
      prisma.orderItem.findFirst.mockResolvedValue(delivered(recipient));

      const mine = await service.findMine("u1", "classic-tee");

      expect(mine).toEqual({ canReview: true, review: null, suggestedName: suggested });
    });

    it("counts only the caller's delivered orders containing the product", async () => {
      await service.findMine("u1", "classic-tee");

      expect(prisma.orderItem.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { productId: "p1", order: { userId: "u1", status: "DELIVERED" } },
        }),
      );
    });

    it("can't review without one, and suggests no name", async () => {
      expect(await service.findMine("u1", "classic-tee")).toEqual({
        canReview: false,
        review: null,
        suggestedName: null,
      });
    });

    it("404s for a product shoppers can't see", async () => {
      prisma.product.findFirst.mockResolvedValue(null);

      await expect(service.findMine("u1", "secret")).rejects.toThrow(NotFoundException);
      expect(prisma.product.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { OR: [{ id: "secret" }, { slug: "secret" }], status: "ACTIVE" },
        }),
      );
    });
  });

  describe("writeMine", () => {
    it("refuses someone without a delivered order of the product", async () => {
      await expect(
        service.writeMine("u1", "classic-tee", { rating: 5, authorName: "Jane" }),
      ).rejects.toThrow(ForbiddenException);
      expect(prisma.review.upsert).not.toHaveBeenCalled();
    });

    it("creates or replaces the one review, clearing what the rewrite leaves out, keeping its status", async () => {
      prisma.orderItem.findFirst.mockResolvedValue(delivered("Jane Doe"));

      await service.writeMine("u1", "classic-tee", { rating: 3, authorName: "Jane D." });

      expect(prisma.review.upsert).toHaveBeenCalledWith({
        where: { productId_userId: { productId: "p1", userId: "u1" } },
        create: {
          productId: "p1",
          userId: "u1",
          rating: 3,
          authorName: "Jane D.",
          title: null,
          body: null,
        },
        // No status: a review staff hid stays hidden when rewritten.
        update: { rating: 3, authorName: "Jane D.", title: null, body: null },
      });
    });
  });

  describe("listForProduct", () => {
    it("summarises visible reviews, the average to one decimal place", async () => {
      prisma.review.groupBy.mockResolvedValue([
        { rating: 5, _count: { _all: 2 } },
        { rating: 4, _count: { _all: 1 } },
      ]);
      prisma.review.count.mockResolvedValue(3);

      const result = await service.listForProduct("classic-tee", {
        page: 1,
        pageSize: 10,
        sort: "newest",
      });

      expect(result.summary).toEqual({
        average: 4.7, // 14 / 3 = 4.666...
        count: 3,
        breakdown: { 1: 0, 2: 0, 3: 0, 4: 1, 5: 2 },
      });
      expect(prisma.review.groupBy).toHaveBeenCalledWith(
        expect.objectContaining({ where: { productId: "p1", status: "VISIBLE" } }),
      );
    });

    it.each([
      ["newest", [{ createdAt: "desc" }, { id: "desc" }]],
      ["highest", [{ rating: "desc" }, { createdAt: "desc" }, { id: "desc" }]],
      ["lowest", [{ rating: "asc" }, { createdAt: "desc" }, { id: "desc" }]],
    ] as const)("sorts %s, newest first among equals", async (sort, orderBy) => {
      await service.listForProduct("classic-tee", { page: 2, pageSize: 5, sort });

      expect(prisma.review.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { productId: "p1", status: "VISIBLE" },
          orderBy,
          skip: 5,
          take: 5,
        }),
      );
    });
  });

  describe("moderate", () => {
    beforeEach(() => {
      prisma.review.findUnique.mockResolvedValue(row());
      prisma.review.update.mockResolvedValue({
        ...row(),
        product: { id: "p1", name: "Classic Tee", slug: "classic-tee" },
        user: { email: "jane@example.com" },
      });
    });

    it("dates a reply when it's set, and clears the date with it", async () => {
      await service.moderate("r1", { reply: "Thank you!" });
      expect(prisma.review.update).toHaveBeenLastCalledWith(
        expect.objectContaining({ data: { reply: "Thank you!", repliedAt: expect.any(Date) } }),
      );

      await service.moderate("r1", { reply: null });
      expect(prisma.review.update).toHaveBeenLastCalledWith(
        expect.objectContaining({ data: { reply: null, repliedAt: null } }),
      );
    });

    it("leaves the reply alone when only hiding or showing", async () => {
      await service.moderate("r1", { status: "HIDDEN" });

      expect(prisma.review.update).toHaveBeenLastCalledWith(
        expect.objectContaining({ data: { status: "HIDDEN" } }),
      );
    });

    it("404s for an unknown review", async () => {
      prisma.review.findUnique.mockResolvedValue(null);

      await expect(service.moderate("nope", { status: "HIDDEN" })).rejects.toThrow(
        "Review not found",
      );
    });
  });
});

describe("ratingsByProduct", () => {
  it("averages each product's visible reviews, and gives unreviewed products none", async () => {
    const prisma = buildPrismaMock();
    prisma.review.groupBy.mockResolvedValue([
      { productId: "p1", _avg: { rating: 4.25 }, _count: { _all: 4 } },
    ]);

    const ratings = await ratingsByProduct(prisma as unknown as PrismaService, ["p1", "p2"]);

    expect(ratings.get("p1")).toEqual({ average: 4.3, count: 4 });
    expect(ratings.get("p2")).toEqual({ average: null, count: 0 });
    expect(prisma.review.groupBy).toHaveBeenCalledWith(
      expect.objectContaining({ where: { productId: { in: ["p1", "p2"] }, status: "VISIBLE" } }),
    );
  });
});
