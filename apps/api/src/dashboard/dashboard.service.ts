import { Injectable } from "@nestjs/common";
import type { DashboardSummary, LowStockItem } from "@kiranabar/types";
import { describeVariant } from "../orders/email-format";
import { PrismaService } from "../prisma/prisma.service";
import { CheckoutSettingsService } from "../settings/checkout-settings.service";

/** How many of the lowest are listed; the count covers them all. */
const LOW_STOCK_LISTED = 8;
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * What needs staff attention: orders waiting at each step, what's running
 * low, and how many reviews came in this week. Stock follows the store's
 * rule: a product with on-sale variants sells from its variants' stock, so
 * its own count is ignored; anything not on sale is left out.
 */
@Injectable()
export class DashboardService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: CheckoutSettingsService,
  ) {}

  async summary(now: Date): Promise<DashboardSummary> {
    // "Running low": the staff's chosen level or fewer (sold out included).
    const { lowStockThreshold } = await this.settings.get();
    const [byStatus, reviewsThisWeek, lowRows] = await Promise.all([
      this.prisma.order.groupBy({
        by: ["status"],
        where: { status: { in: ["PLACED", "CONFIRMED", "SHIPPED"] } },
        _count: { _all: true },
      }),
      this.prisma.review.count({
        where: { createdAt: { gte: new Date(now.getTime() - WEEK_MS) } },
      }),
      this.prisma.inventory.findMany({
        where: { quantityAvailable: { lte: lowStockThreshold } },
        select: {
          quantityAvailable: true,
          product: {
            select: {
              id: true,
              name: true,
              sku: true,
              status: true,
              variants: { where: { status: "ACTIVE" }, select: { id: true } },
            },
          },
          variant: {
            select: {
              sku: true,
              attributes: true,
              status: true,
              product: { select: { id: true, name: true, status: true } },
            },
          },
        },
      }),
    ]);

    const waiting = (status: string) =>
      byStatus.find((group) => group.status === status)?._count._all ?? 0;

    const low: LowStockItem[] = [];
    for (const row of lowRows) {
      const { product, variant } = row;
      if (product && product.status === "ACTIVE" && product.variants.length === 0) {
        low.push({
          productId: product.id,
          productName: product.name,
          variant: null,
          sku: product.sku,
          quantityAvailable: row.quantityAvailable,
        });
      } else if (variant && variant.status === "ACTIVE" && variant.product.status === "ACTIVE") {
        low.push({
          productId: variant.product.id,
          productName: variant.product.name,
          // Written via productVariantAttributesSchema -- see order.mapper.ts.
          variant: describeVariant(variant.attributes as Record<string, string>),
          sku: variant.sku,
          quantityAvailable: row.quantityAvailable,
        });
      }
    }
    low.sort(
      (a, b) =>
        a.quantityAvailable - b.quantityAvailable || a.productName.localeCompare(b.productName),
    );

    return {
      orders: {
        toConfirm: waiting("PLACED"),
        toShip: waiting("CONFIRMED"),
        outForDelivery: waiting("SHIPPED"),
      },
      lowStock: {
        threshold: lowStockThreshold,
        count: low.length,
        items: low.slice(0, LOW_STOCK_LISTED),
      },
      reviews: { lastSevenDays: reviewsThisWeek },
    };
  }
}
