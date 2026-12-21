import type {
  Order as OrderType,
  OrderItem as OrderItemType,
  OrderRefund,
  OrderTracking,
} from "@kiranabar/types";
import type {
  Order as PrismaOrder,
  OrderItem as PrismaOrderItem,
  Refund as PrismaRefund,
  RefundItem as PrismaRefundItem,
} from "@prisma/client";

export const ORDER_INCLUDE = {
  items: true,
  refunds: { include: { items: true }, orderBy: { createdAt: "asc" } },
} as const;

type OrderWithItems = PrismaOrder & {
  items: PrismaOrderItem[];
  refunds: (PrismaRefund & { items: PrismaRefundItem[] })[];
};

function toRefund(refund: PrismaRefund & { items: PrismaRefundItem[] }): OrderRefund {
  return {
    id: refund.id,
    amount: refund.amount.toFixed(2),
    method: refund.method,
    reference: refund.reference,
    items: refund.items.map((item) => ({ orderItemId: item.orderItemId, quantity: item.quantity })),
    createdAt: refund.createdAt.toISOString(),
  };
}

function toOrderItem(item: PrismaOrderItem): OrderItemType {
  return {
    id: item.id,
    productId: item.productId,
    productName: item.productName,
    productSku: item.productSku,
    variantId: item.variantId,
    variantSku: item.variantSku,
    // Written only via productVariantAttributesSchema at checkout time --
    // see the equivalent comment on toProductVariant in product.mapper.ts.
    variantAttributes: item.variantAttributes as Record<string, string> | null,
    unitPrice: item.unitPrice.toFixed(2),
    quantity: item.quantity,
    lineTotal: item.lineTotal.toFixed(2),
    returnedQuantity: item.returnedQuantity,
  };
}

export function toOrder(order: OrderWithItems): OrderType {
  return {
    id: order.id,
    status: order.status,
    autoConfirmed: order.autoConfirmed,
    paymentMethod: order.paymentMethod,
    paymentStatus: order.paymentStatus,
    items: order.items.map(toOrderItem),
    subtotal: order.subtotal.toFixed(2),
    shippingFee: order.shippingFee.toFixed(2),
    total: order.total.toFixed(2),
    currency: order.currency,
    refundedTotal: order.refundedTotal.toFixed(2),
    refunds: order.refunds.map(toRefund),
    email: order.email,
    isGuest: order.userId === null,
    shippingAddress: {
      recipientName: order.shippingRecipientName,
      line1: order.shippingLine1,
      line2: order.shippingLine2,
      city: order.shippingCity,
      state: order.shippingState,
      postalCode: order.shippingPostalCode,
      country: order.shippingCountry,
      phone: order.shippingPhone,
    },
    // Written together at checkout, so a name means the whole address is there.
    billingAddress:
      order.billingName === null
        ? null
        : {
            recipientName: order.billingName,
            line1: order.billingLine1 ?? "",
            line2: order.billingLine2,
            city: order.billingCity ?? "",
            state: order.billingState ?? "",
            postalCode: order.billingPostalCode,
            country: order.billingCountry ?? "PK",
            phone: order.billingPhone,
          },
    createdAt: order.createdAt.toISOString(),
    updatedAt: order.updatedAt.toISOString(),
  };
}

/** "#1A2B3C4D": the order number shoppers see -- the id's last 8 hex digits. */
export function orderReference(id: string): string {
  return `#${id.replaceAll("-", "").slice(-8).toUpperCase()}`;
}

/** What "Track your order" may show: progress and contents, nothing personal. */
/** Tracking needs only the lines: no refunds, nothing personal. */
export function toOrderTracking(order: PrismaOrder & { items: PrismaOrderItem[] }): OrderTracking {
  return {
    reference: orderReference(order.id),
    status: order.status,
    paymentMethod: order.paymentMethod,
    paymentStatus: order.paymentStatus,
    items: order.items.map((item) => ({
      productName: item.productName,
      variantAttributes: item.variantAttributes as Record<string, string> | null,
      quantity: item.quantity,
    })),
    total: order.total.toFixed(2),
    refundedTotal: order.refundedTotal.toFixed(2),
    currency: order.currency,
    city: order.shippingCity,
    createdAt: order.createdAt.toISOString(),
    updatedAt: order.updatedAt.toISOString(),
  };
}
