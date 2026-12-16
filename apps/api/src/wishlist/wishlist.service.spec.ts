import { NotFoundException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PrismaService } from "../prisma/prisma.service";
import { WishlistService } from "./wishlist.service";

const PRODUCT = {
  id: "p1",
  name: "Flower Bracelet",
  slug: "flower-bracelet",
  description: null,
  sku: "FB-1",
  price: new Prisma.Decimal("945.00"),
  salePrice: null,
  currency: "PKR",
  status: "ACTIVE" as const,
  collectionId: null,
  collection: null,
  images: [],
  inventory: null,
  variants: [],
  createdAt: new Date("2026-12-01T00:00:00.000Z"),
  updatedAt: new Date("2026-12-01T00:00:00.000Z"),
};

function item(product: object, addedAt = "2026-12-15T10:00:00.000Z") {
  return { productId: (product as { id: string }).id, product, createdAt: new Date(addedAt) };
}

function buildPrismaMock() {
  return {
    // Product ratings (see reviews/ratings.ts): no reviews unless a test says so.
    review: { groupBy: vi.fn().mockResolvedValue([]) },
    product: { findUnique: vi.fn() },
    wishlist: {
      findUnique: vi.fn(),
      upsert: vi.fn().mockResolvedValue({ id: "w1" }),
      delete: vi.fn(),
    },
    wishlistItem: { upsert: vi.fn(), deleteMany: vi.fn() },
  };
}

describe("WishlistService", () => {
  let prisma: ReturnType<typeof buildPrismaMock>;
  let service: WishlistService;

  beforeEach(() => {
    prisma = buildPrismaMock();
    service = new WishlistService(prisma as unknown as PrismaService);
  });

  describe("getWishlist", () => {
    it("is empty for a visitor with no wishlist yet, without touching the database", async () => {
      await expect(service.getWishlist({})).resolves.toEqual({ items: [] });
      expect(prisma.wishlist.findUnique).not.toHaveBeenCalled();
    });

    it("lists saved products newest first, leaving out ones no longer on sale", async () => {
      prisma.wishlist.findUnique.mockResolvedValue({
        id: "w1",
        items: [
          item(PRODUCT, "2026-12-15T10:00:00.000Z"),
          item({ ...PRODUCT, id: "p2", status: "ARCHIVED" }, "2026-12-15T11:00:00.000Z"),
          item({ ...PRODUCT, id: "p3", slug: "p3" }, "2026-12-15T12:00:00.000Z"),
        ],
      });

      const wishlist = await service.getWishlist({ userId: "u1" });

      expect(wishlist.items.map((entry) => entry.product.id)).toEqual(["p3", "p1"]);
      expect(wishlist.items[1]).toMatchObject({ addedAt: "2026-12-15T10:00:00.000Z" });
      expect(prisma.wishlist.findUnique).toHaveBeenCalledWith(
        expect.objectContaining({ where: { userId: "u1" } }),
      );
    });
  });

  describe("addItem", () => {
    it("saves an on-sale product once, however often it's added", async () => {
      prisma.product.findUnique.mockResolvedValue(PRODUCT);
      prisma.wishlist.findUnique.mockResolvedValue({ id: "w1", items: [item(PRODUCT)] });

      await service.addItem({ guestToken: "g1" }, "p1");

      expect(prisma.wishlist.upsert).toHaveBeenCalledWith({
        where: { guestToken: "g1" },
        create: { guestToken: "g1" },
        update: {},
      });
      expect(prisma.wishlistItem.upsert).toHaveBeenCalledWith({
        where: { wishlistId_productId: { wishlistId: "w1", productId: "p1" } },
        create: { wishlistId: "w1", productId: "p1" },
        update: {},
      });
    });

    it.each([
      ["doesn't exist", null],
      ["isn't on sale", { ...PRODUCT, status: "DRAFT" }],
    ])("404s when the product %s", async (_case, found) => {
      prisma.product.findUnique.mockResolvedValue(found);

      await expect(service.addItem({ userId: "u1" }, "p1")).rejects.toThrow(
        new NotFoundException("Product not found"),
      );
      expect(prisma.wishlist.upsert).not.toHaveBeenCalled();
    });
  });

  it("removes a saved product (a no-op if it wasn't saved)", async () => {
    prisma.wishlist.findUnique.mockResolvedValue({ id: "w1", items: [] });

    await service.removeItem({ userId: "u1" }, "p1");

    expect(prisma.wishlistItem.deleteMany).toHaveBeenCalledWith({
      where: { wishlistId: "w1", productId: "p1" },
    });
  });

  describe("mergeGuestWishlistIntoUser", () => {
    it("moves the guest's products into the user's wishlist, then deletes the guest's", async () => {
      prisma.wishlist.findUnique.mockResolvedValue({
        id: "guest-w",
        items: [{ productId: "p1" }, { productId: "p2" }],
      });
      prisma.wishlist.upsert.mockResolvedValue({ id: "user-w" });

      await service.mergeGuestWishlistIntoUser("g1", "u1");

      expect(prisma.wishlist.upsert).toHaveBeenCalledWith({
        where: { userId: "u1" },
        create: { userId: "u1" },
        update: {},
      });
      // Upserts: a product already in the user's wishlist isn't duplicated.
      expect(prisma.wishlistItem.upsert.mock.calls.map(([args]) => args.create)).toEqual([
        { wishlistId: "user-w", productId: "p1" },
        { wishlistId: "user-w", productId: "p2" },
      ]);
      expect(prisma.wishlist.delete).toHaveBeenCalledWith({ where: { id: "guest-w" } });
    });

    it("does nothing without a guest wishlist", async () => {
      prisma.wishlist.findUnique.mockResolvedValue(null);

      await service.mergeGuestWishlistIntoUser("g1", "u1");
      await service.mergeGuestWishlistIntoUser(undefined, "u1");

      expect(prisma.wishlist.upsert).not.toHaveBeenCalled();
      expect(prisma.wishlist.delete).not.toHaveBeenCalled();
    });
  });
});
