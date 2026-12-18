import { Injectable } from "@nestjs/common";
import type { CheckoutSettings } from "@kiranabar/types";
import type { CheckoutSettingsInput } from "@kiranabar/validation";
import { Prisma, type CheckoutSettings as SettingsRow } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";

/** There's exactly one settings row; it's created with the schema's defaults on first use. */
const SETTINGS_ID = 1;

/** What checkout would charge for a given subtotal, under the current settings. */
export interface Quote {
  shippingFee: Prisma.Decimal;
  total: Prisma.Decimal;
  freeShippingThreshold: Prisma.Decimal | null;
  cashOnDeliveryLimit: Prisma.Decimal | null;
}

/**
 * Store-wide delivery and payment settings, and the delivery-fee rule built
 * on them. The cart (to show the fee before checkout) and checkout (to
 * charge it) both quote through here, so they always agree.
 */
@Injectable()
export class CheckoutSettingsService {
  constructor(private readonly prisma: PrismaService) {}

  async get(): Promise<CheckoutSettings> {
    return toSettings(await this.load());
  }

  async update(input: CheckoutSettingsInput): Promise<CheckoutSettings> {
    const row = await this.prisma.checkoutSettings.upsert({
      where: { id: SETTINGS_ID },
      create: { id: SETTINGS_ID, ...input },
      update: input,
    });
    return toSettings(row);
  }

  /**
   * The delivery fee is charged below the free-delivery threshold (always,
   * when there's no threshold) -- but never on an empty cart.
   */
  async quote(subtotal: Prisma.Decimal): Promise<Quote> {
    const settings = await this.load();
    const free =
      subtotal.isZero() ||
      (settings.freeShippingThreshold !== null &&
        subtotal.greaterThanOrEqualTo(settings.freeShippingThreshold));
    const shippingFee = free ? new Prisma.Decimal(0) : settings.shippingFee;

    return {
      shippingFee,
      total: subtotal.plus(shippingFee),
      freeShippingThreshold: settings.freeShippingThreshold,
      cashOnDeliveryLimit: settings.cashOnDeliveryLimit,
    };
  }

  private load(): Promise<SettingsRow> {
    return this.prisma.checkoutSettings.upsert({
      where: { id: SETTINGS_ID },
      create: { id: SETTINGS_ID },
      update: {},
    });
  }
}

function toSettings(row: SettingsRow): CheckoutSettings {
  return {
    shippingFee: row.shippingFee.toFixed(2),
    freeShippingThreshold: row.freeShippingThreshold?.toFixed(2) ?? null,
    cashOnDeliveryLimit: row.cashOnDeliveryLimit?.toFixed(2) ?? null,
    autoConfirmTrusted: row.autoConfirmTrusted,
    lowStockThreshold: row.lowStockThreshold,
  };
}
