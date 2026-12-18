import { Prisma } from "@prisma/client";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PrismaService } from "../prisma/prisma.service";
import { CheckoutSettingsService } from "./checkout-settings.service";

function row(overrides: Record<string, unknown> = {}) {
  return {
    id: 1,
    shippingFee: new Prisma.Decimal("250"),
    freeShippingThreshold: new Prisma.Decimal("5000"),
    cashOnDeliveryLimit: null,
    autoConfirmTrusted: true,
    lowStockThreshold: 5,
    updatedAt: new Date(),
    ...overrides,
  };
}

describe("CheckoutSettingsService", () => {
  let prisma: { checkoutSettings: { upsert: ReturnType<typeof vi.fn> } };
  let service: CheckoutSettingsService;

  beforeEach(() => {
    prisma = { checkoutSettings: { upsert: vi.fn().mockResolvedValue(row()) } };
    service = new CheckoutSettingsService(prisma as unknown as PrismaService);
  });

  describe("get", () => {
    it("creates the single settings row with its defaults the first time, and returns amounts as strings", async () => {
      await expect(service.get()).resolves.toEqual({
        shippingFee: "250.00",
        freeShippingThreshold: "5000.00",
        cashOnDeliveryLimit: null,
        autoConfirmTrusted: true,
        lowStockThreshold: 5,
      });
      expect(prisma.checkoutSettings.upsert).toHaveBeenCalledWith({
        where: { id: 1 },
        create: { id: 1 },
        update: {},
      });
    });
  });

  describe("update", () => {
    it("saves every setting, null switching one off", async () => {
      prisma.checkoutSettings.upsert.mockResolvedValue(
        row({
          shippingFee: new Prisma.Decimal("150"),
          freeShippingThreshold: null,
          autoConfirmTrusted: false,
          lowStockThreshold: 5,
        }),
      );

      const result = await service.update({
        shippingFee: "150",
        freeShippingThreshold: null,
        cashOnDeliveryLimit: null,
        autoConfirmTrusted: false,
        lowStockThreshold: 5,
      });

      const data = {
        shippingFee: "150",
        freeShippingThreshold: null,
        cashOnDeliveryLimit: null,
        autoConfirmTrusted: false,
        lowStockThreshold: 5,
      };
      expect(prisma.checkoutSettings.upsert).toHaveBeenCalledWith({
        where: { id: 1 },
        create: { id: 1, ...data },
        update: data,
      });
      expect(result).toEqual({
        shippingFee: "150.00",
        freeShippingThreshold: null,
        cashOnDeliveryLimit: null,
        autoConfirmTrusted: false,
        lowStockThreshold: 5,
      });
    });
  });

  describe("quote", () => {
    it("charges the delivery fee below the free-delivery threshold", async () => {
      const quote = await service.quote(new Prisma.Decimal("4999.99"));

      expect(quote.shippingFee.toFixed(2)).toBe("250.00");
      expect(quote.total.toFixed(2)).toBe("5249.99");
      expect(quote.freeShippingThreshold?.toFixed(2)).toBe("5000.00");
    });

    it("delivers free at or above the threshold", async () => {
      const quote = await service.quote(new Prisma.Decimal("5000"));

      expect(quote.shippingFee.toFixed(2)).toBe("0.00");
      expect(quote.total.toFixed(2)).toBe("5000.00");
    });

    it("always charges the fee when there's no threshold", async () => {
      prisma.checkoutSettings.upsert.mockResolvedValue(row({ freeShippingThreshold: null }));

      const quote = await service.quote(new Prisma.Decimal("100000"));

      expect(quote.shippingFee.toFixed(2)).toBe("250.00");
    });

    it("charges nothing on an empty cart", async () => {
      const quote = await service.quote(new Prisma.Decimal("0"));

      expect(quote.shippingFee.toFixed(2)).toBe("0.00");
      expect(quote.total.toFixed(2)).toBe("0.00");
    });

    it("passes on the cash-on-delivery limit", async () => {
      prisma.checkoutSettings.upsert.mockResolvedValue(
        row({ cashOnDeliveryLimit: new Prisma.Decimal("20000") }),
      );

      const quote = await service.quote(new Prisma.Decimal("100"));

      expect(quote.cashOnDeliveryLimit?.toFixed(2)).toBe("20000.00");
    });
  });
});
