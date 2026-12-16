import { Injectable, NotFoundException } from "@nestjs/common";
import type { Wishlist } from "@kiranabar/types";
import type { CartOwner } from "../cart/cart-owner";
import { PUBLIC_PRODUCT_INCLUDE, toProduct } from "../products/product.mapper";
import { ratingsByProduct } from "../reviews/ratings";
import { PrismaService } from "../prisma/prisma.service";

const WISHLIST_INCLUDE = {
  items: { include: { product: { include: PUBLIC_PRODUCT_INCLUDE } } },
} as const;

/**
 * Saved products, for a signed-in user or a guest. Whose wishlist is always
 * resolved from the owner (user id, else the guest token the cart also
 * uses) -- like CartService, never by spreading the owner into a `where`.
 */
@Injectable()
export class WishlistService {
  constructor(private readonly prisma: PrismaService) {}

  async getWishlist(owner: CartOwner): Promise<Wishlist> {
    const where = this.ownerWhere(owner);
    if (!where) {
      return { items: [] };
    }

    const wishlist = await this.prisma.wishlist.findUnique({ where, include: WISHLIST_INCLUDE });
    const saved = (wishlist?.items ?? [])
      // Archived or drafted since it was saved: no longer something to buy.
      .filter((item) => item.product.status === "ACTIVE")
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    const ratings = await ratingsByProduct(
      this.prisma,
      saved.map((item) => item.productId),
    );
    const items = saved.map((item) => ({
      product: toProduct(item.product, ratings.get(item.productId)),
      addedAt: item.createdAt.toISOString(),
    }));
    return { items };
  }

  /** Saves a product shoppers can see; saving it again is a no-op. */
  async addItem(owner: CartOwner, productId: string): Promise<Wishlist> {
    const product = await this.prisma.product.findUnique({ where: { id: productId } });
    if (!product || product.status !== "ACTIVE") {
      throw new NotFoundException("Product not found");
    }

    const wishlist = await this.upsertWishlist(owner);
    await this.saveItem(wishlist.id, productId);
    return this.getWishlist(owner);
  }

  async removeItem(owner: CartOwner, productId: string): Promise<Wishlist> {
    const where = this.ownerWhere(owner);
    const wishlist = where ? await this.prisma.wishlist.findUnique({ where }) : null;
    if (wishlist) {
      await this.prisma.wishlistItem.deleteMany({ where: { wishlistId: wishlist.id, productId } });
    }
    return this.getWishlist(owner);
  }

  /** On login/register: the guest's saved products join the user's, then the guest's list goes. */
  async mergeGuestWishlistIntoUser(guestToken: string | undefined, userId: string): Promise<void> {
    if (!guestToken) {
      return;
    }

    const guestWishlist = await this.prisma.wishlist.findUnique({
      where: { guestToken },
      include: { items: true },
    });
    if (!guestWishlist) {
      return;
    }

    if (guestWishlist.items.length > 0) {
      const userWishlist = await this.upsertWishlist({ userId });
      for (const item of guestWishlist.items) {
        await this.saveItem(userWishlist.id, item.productId);
      }
    }
    await this.prisma.wishlist.delete({ where: { id: guestWishlist.id } });
  }

  private ownerWhere(owner: CartOwner): { userId: string } | { guestToken: string } | null {
    if (owner.userId) return { userId: owner.userId };
    if (owner.guestToken) return { guestToken: owner.guestToken };
    return null;
  }

  private upsertWishlist(owner: CartOwner) {
    const where = this.ownerWhere(owner);
    if (!where) {
      throw new Error("A wishlist needs an owner: a user or a guest token");
    }
    return this.prisma.wishlist.upsert({ where, create: where, update: {} });
  }

  private saveItem(wishlistId: string, productId: string) {
    return this.prisma.wishlistItem.upsert({
      where: { wishlistId_productId: { wishlistId, productId } },
      create: { wishlistId, productId },
      update: {},
    });
  }
}
