import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PrismaService } from "../prisma/prisma.service";
import type { CheckoutSettingsService } from "../settings/checkout-settings.service";
import { DashboardService } from "./dashboard.service";

const NOW = new Date("2026-12-20T12:00:00.000Z");

/** An inventory row as the low-stock query returns it. */
function productStock(
  name: string,
  quantityAvailable: number,
  overrides: { status?: string; activeVariants?: number } = {},
) {
  return {
    quantityAvailable,
    variant: null,
    product: {
      id: `p-${name}`,
      name,
      sku: `SKU-${name}`,
      status: overrides.status ?? "ACTIVE",
      variants: Array.from({ length: overrides.activeVariants ?? 0 }, (_, n) => ({ id: `v${n}` })),
    },
  };
}
function variantStock(
  name: string,
  attributes: Record<string, string>,
  quantityAvailable: number,
  overrides: { status?: string; productStatus?: string } = {},
) {
  return {
    quantityAvailable,
    product: null,
    variant: {
      sku: `SKU-${name}-V`,
      attributes,
      status: overrides.status ?? "ACTIVE",
      product: { id: `p-${name}`, name, status: overrides.productStatus ?? "ACTIVE" },
    },
  };
}

describe("DashboardService", () => {
  let prisma: {
    order: { groupBy: ReturnType<typeof vi.fn> };
    review: { count: ReturnType<typeof vi.fn> };
    inventory: { findMany: ReturnType<typeof vi.fn> };
  };
  let settings: { get: ReturnType<typeof vi.fn> };
  let service: DashboardService;

  beforeEach(() => {
    settings = { get: vi.fn().mockResolvedValue({ lowStockThreshold: 5 }) };
    prisma = {
      order: { groupBy: vi.fn().mockResolvedValue([]) },
      review: { count: vi.fn().mockResolvedValue(0) },
      inventory: { findMany: vi.fn().mockResolvedValue([]) },
    };
    service = new DashboardService(
      prisma as unknown as PrismaService,
      settings as unknown as CheckoutSettingsService,
    );
  });

  it("counts the orders waiting at each step", async () => {
    prisma.order.groupBy.mockResolvedValue([
      { status: "PLACED", _count: { _all: 3 } },
      { status: "SHIPPED", _count: { _all: 4 } },
      { status: "DELIVERED", _count: { _all: 10 } },
    ]);

    const { orders } = await service.summary(NOW);

    expect(orders).toEqual({ toConfirm: 3, toShip: 0, outForDelivery: 4 });
    expect(prisma.order.groupBy).toHaveBeenCalledWith({
      by: ["status"],
      where: { status: { in: ["PLACED", "CONFIRMED", "SHIPPED"] } },
      _count: { _all: true },
    });
  });

  it("counts the reviews written in the last seven days", async () => {
    prisma.review.count.mockResolvedValue(6);

    const { reviews } = await service.summary(NOW);

    expect(reviews).toEqual({ lastSevenDays: 6 });
    expect(prisma.review.count).toHaveBeenCalledWith({
      where: { createdAt: { gte: new Date("2026-12-13T12:00:00.000Z") } },
    });
  });

  it("lists what's running low, lowest first: a product's own stock, or each variant's", async () => {
    prisma.inventory.findMany.mockResolvedValue([
      productStock("Steel Pot", 4),
      variantStock("Hoodie", { color: "Red", size: "M" }, 0),
      productStock("Gold Bangle", 2),
    ]);

    const { lowStock } = await service.summary(NOW);

    expect(prisma.inventory.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { quantityAvailable: { lte: 5 } } }),
    );
    expect(lowStock).toEqual({
      threshold: 5,
      count: 3,
      items: [
        {
          productId: "p-Hoodie",
          productName: "Hoodie",
          variant: "Color: Red · Size: M",
          sku: "SKU-Hoodie-V",
          quantityAvailable: 0,
        },
        {
          productId: "p-Gold Bangle",
          productName: "Gold Bangle",
          variant: null,
          sku: "SKU-Gold Bangle",
          quantityAvailable: 2,
        },
        {
          productId: "p-Steel Pot",
          productName: "Steel Pot",
          variant: null,
          sku: "SKU-Steel Pot",
          quantityAvailable: 4,
        },
      ],
    });
  });

  it("ignores what isn't on sale, and a product's own stock when its variants hold it", async () => {
    prisma.inventory.findMany.mockResolvedValue([
      productStock("Archived Lamp", 0, { status: "ARCHIVED" }),
      productStock("Hoodie", 0, { activeVariants: 2 }),
      variantStock("Old Hoodie", { size: "S" }, 1, { status: "ARCHIVED" }),
      variantStock("Draft Tee", { size: "L" }, 1, { productStatus: "DRAFT" }),
    ]);

    const { lowStock } = await service.summary(NOW);

    expect(lowStock).toEqual({ threshold: 5, count: 0, items: [] });
  });

  it("shows the eight lowest, counting them all", async () => {
    prisma.inventory.findMany.mockResolvedValue(
      Array.from({ length: 11 }, (_, n) => productStock(`Item ${n}`, n % 6)),
    );

    const { lowStock } = await service.summary(NOW);

    expect(lowStock.count).toBe(11);
    expect(lowStock.items).toHaveLength(8);
    expect(lowStock.items.map((item) => item.quantityAvailable)).toEqual([0, 0, 1, 1, 2, 2, 3, 3]);
  });

  it("uses the stock level staff chose in the settings", async () => {
    settings.get.mockResolvedValue({ lowStockThreshold: 12 });
    prisma.inventory.findMany.mockResolvedValue([productStock("Steel Pot", 11)]);

    const { lowStock } = await service.summary(NOW);

    expect(prisma.inventory.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { quantityAvailable: { lte: 12 } } }),
    );
    expect(lowStock).toMatchObject({ threshold: 12, count: 1 });
  });
});
