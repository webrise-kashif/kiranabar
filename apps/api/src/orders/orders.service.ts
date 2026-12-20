import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from "@nestjs/common";
import type {
  CustomerOrderHistory,
  Order,
  OrderStatus,
  OrderTracking,
  PaginatedResult,
  PlacedOrder,
} from "@kiranabar/types";
import type {
  CheckoutInput,
  OrderQuery,
  RefundInput,
  TrackOrderInput,
} from "@kiranabar/validation";
import { Prisma } from "@prisma/client";
import type { CartOwner } from "../cart/cart-owner";
import { CartService } from "../cart/cart.service";
import { PrismaService } from "../prisma/prisma.service";
import { AppConfigService } from "../config/app-config.service";
import { EmailService } from "../email/email.service";
import { CheckoutSettingsService } from "../settings/checkout-settings.service";
import { EmailWordingService } from "../settings/email-wording.service";
import { StoreContactService } from "../settings/store-contact.service";
import { lowStockEmail, type RanLow } from "../inventory/low-stock-email";
import { describeVariant } from "./email-format";
import { newOrderEmail } from "./new-order-email";
import { orderConfirmationEmail } from "./order-confirmation-email";
import { orderStatusEmail, statusEmailKind } from "./order-status-email";
import { refundEmail } from "./refund-email";
import { formatRupees } from "./money";
import { ORDER_INCLUDE, toOrder, toOrderTracking } from "./order.mapper";

/** Who is checking out: a signed-in customer, or a guest identified by their cart's token. */
export type Shopper = { userId: string; email: string } | { guestToken?: string };

/** Who may see or cancel an order: its account, staff, or a guest holding its access token. */
export type OrderViewer = { userId: string; isStaff: boolean } | { token: string };

/** Who may cancel an order: its account, or a guest holding its access token. */
export type OrderCanceller = { userId: string } | { token: string };

/**
 * Order flow for customers, guests and staff. Checkout works with or
 * without an account (a guest gets a one-time access token for their
 * order); `findOrders`/`findOrder` are role-aware the same way
 * `ProductsService.findMany`/`findOne` are (an ADMIN/SUPER_ADMIN caller
 * sees every order, a CUSTOMER only their own); `updateStatus` and
 * `customerHistory` are admin-only, enforced by `@Roles(...)` on the
 * controller, not here.
 *
 * Payment is cash on delivery: an order is PLACED, CONFIRMED by staff
 * (usually by phoning the customer), SHIPPED, then DELIVERED -- which is
 * when the courier collects the cash, so it's also when the order becomes
 * PAID.
 *
 * `checkout` is the one place in this codebase that reaches into another
 * domain's Prisma tables (Product, Inventory) directly rather than going
 * through ProductsService/InventoryService, because it needs all of
 * order-creation + stock-decrement + cart-clearing to happen in a single
 * database transaction -- and the per-service `this.prisma` pattern used
 * everywhere else has no way to share one transaction handle across
 * services. This is a deliberate, narrow exception; see docs/orders.md.
 */
@Injectable()
export class OrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cartService: CartService,
    private readonly checkoutSettings: CheckoutSettingsService,
    private readonly email: EmailService,
    private readonly config: AppConfigService,
    private readonly wording: EmailWordingService,
    private readonly storeContact: StoreContactService,
  ) {}

  private readonly logger = new Logger(OrdersService.name);

  async checkout(shopper: Shopper, input: CheckoutInput): Promise<PlacedOrder> {
    const owner: CartOwner =
      "userId" in shopper ? { userId: shopper.userId } : { guestToken: shopper.guestToken };
    const cart = await this.cartService.getCart(owner);

    if (cart.items.length === 0) {
      throw new BadRequestException("Cart is empty");
    }

    // A guest's email is the only way to reach them about the order; an
    // account's email comes from the account, whatever the body says.
    const email = "userId" in shopper ? shopper.email : input.email;
    if (!email) {
      throw new BadRequestException("Enter your email so we can send you order updates");
    }

    // Quoted on the cart's current prices; the items are re-priced inside
    // the transaction below, and the fee re-quoted on that subtotal.
    const cartQuote = await this.checkoutSettings.quote(new Prisma.Decimal(cart.subtotal));
    assertWithinCashOnDeliveryLimit(cartQuote.total, cartQuote.cashOnDeliveryLimit);

    const accessToken = "userId" in shopper ? undefined : randomBytes(32).toString("hex");
    const autoConfirm = await this.shouldAutoConfirm(input.shippingAddress.phone);
    // Items this order takes down to the staff's warning level (or sells out).
    const { lowStockThreshold } = await this.checkoutSettings.get();
    const ranLow: RanLow[] = [];

    const order = await this.prisma.$transaction(async (tx) => {
      const orderItemsData: Prisma.OrderItemCreateManyOrderInput[] = [];

      for (const cartItem of cart.items) {
        const product = await tx.product.findUnique({
          where: { id: cartItem.productId },
          include: { inventory: true },
        });

        if (!product || product.status !== "ACTIVE") {
          throw new BadRequestException(`"${cartItem.product.name}" is no longer available`);
        }

        // A cart line pinned to a variant checks/decrements that variant's
        // own inventory instead of the product's -- see cart.service.ts's
        // assertWithinStock for the equivalent add-to-cart-time rule.
        const variant = cartItem.variantId
          ? await tx.productVariant.findUnique({
              where: { id: cartItem.variantId },
              include: { inventory: true },
            })
          : null;

        if (cartItem.variantId && (!variant || variant.status !== "ACTIVE")) {
          throw new BadRequestException(`"${cartItem.product.name}" is no longer available`);
        }

        const inventory = variant?.inventory ?? product.inventory;

        if (!inventory || inventory.quantityAvailable < cartItem.quantity) {
          throw new BadRequestException(`Not enough stock for "${product.name}"`);
        }

        // Same optimistic-concurrency guard InventoryService.adjust() uses
        // (docs/database.md) -- a concurrent checkout for the same
        // product/variant fails this update rather than both succeeding
        // and overselling.
        const decremented = await tx.inventory.updateMany({
          where: variant
            ? { variantId: variant.id, version: inventory.version }
            : { productId: product.id, version: inventory.version },
          data: {
            quantityAvailable: { decrement: cartItem.quantity },
            version: { increment: 1 },
          },
        });

        if (decremented.count === 0) {
          throw new ConflictException(`Stock for "${product.name}" changed -- please try again`);
        }

        // Warn as it crosses the level, and again as it sells out -- not
        // on every order in between.
        const left = inventory.quantityAvailable - cartItem.quantity;
        const crossesLevel =
          inventory.quantityAvailable > lowStockThreshold && left <= lowStockThreshold;
        if (crossesLevel || left === 0) {
          ranLow.push({
            productName: product.name,
            // Written via productVariantAttributesSchema -- see order.mapper.ts.
            variant: variant ? describeVariant(variant.attributes as Record<string, string>) : null,
            sku: variant?.sku ?? product.sku,
            left,
          });
        }

        const unitPrice = variant
          ? (variant.salePrice ?? variant.price)
          : (product.salePrice ?? product.price);

        orderItemsData.push({
          productId: product.id,
          productName: product.name,
          productSku: product.sku,
          variantId: variant?.id,
          variantSku: variant?.sku,
          // Written only via productVariantAttributesSchema, so never
          // actually JSON null despite Prisma's JsonValue type allowing it.
          variantAttributes: variant?.attributes as Prisma.InputJsonValue | undefined,
          unitPrice,
          quantity: cartItem.quantity,
          lineTotal: unitPrice.times(cartItem.quantity),
        });
      }

      const subtotal = orderItemsData.reduce(
        (sum, item) => sum.plus(item.lineTotal as Prisma.Decimal),
        new Prisma.Decimal(0),
      );
      const quote = subtotal.equals(cart.subtotal)
        ? cartQuote
        : await this.checkoutSettings.quote(subtotal);
      assertWithinCashOnDeliveryLimit(quote.total, quote.cashOnDeliveryLimit);

      const createdOrder = await tx.order.create({
        data: {
          userId: "userId" in shopper ? shopper.userId : undefined,
          email,
          guestAccessTokenHash: accessToken ? sha256(accessToken) : undefined,
          // A number with a clean record skips the confirmation call.
          status: autoConfirm ? "CONFIRMED" : "PLACED",
          autoConfirmed: autoConfirm,
          paymentMethod: input.paymentMethod,
          subtotal,
          shippingFee: quote.shippingFee,
          total: quote.total,
          currency: cart.currency,
          shippingRecipientName: input.shippingAddress.recipientName,
          shippingLine1: input.shippingAddress.line1,
          shippingLine2: input.shippingAddress.line2,
          shippingCity: input.shippingAddress.city,
          shippingState: input.shippingAddress.state,
          shippingPostalCode: input.shippingAddress.postalCode,
          shippingCountry: input.shippingAddress.country,
          shippingPhone: input.shippingAddress.phone,
          billingName: input.billingAddress?.recipientName,
          billingLine1: input.billingAddress?.line1,
          billingLine2: input.billingAddress?.line2,
          billingCity: input.billingAddress?.city,
          billingState: input.billingAddress?.state,
          billingPostalCode: input.billingAddress?.postalCode,
          billingCountry: input.billingAddress?.country,
          billingPhone: input.billingAddress?.phone,
          items: { create: orderItemsData },
        },
        include: ORDER_INCLUDE,
      });

      // The cart is now consumed into the order -- clear it directly
      // within the same transaction rather than via CartService.clear(),
      // for the same atomicity reason noted above. Branch explicitly: an
      // undefined field in a where clause would match every cart.
      await tx.cart.deleteMany({
        where: "userId" in shopper ? { userId: shopper.userId } : { guestToken: owner.guestToken },
      });

      return createdOrder;
    });

    const placed = toOrder(order);
    // Sent once the order is safely saved, without holding up the response;
    // a mail problem is logged, never turned into a failed order.
    void this.sendConfirmation(placed, accessToken);
    void this.notifyStore(placed);
    if (ranLow.length > 0) void this.warnLowStock(ranLow, lowStockThreshold);

    return accessToken ? { ...placed, accessToken } : placed;
  }

  /**
   * Tells the staff about a new order, with how earlier orders to the same
   * number went. Independent of the customer's email; if the history can't
   * be looked up, the email still goes, just without it.
   */
  private async notifyStore(order: Order): Promise<void> {
    let history: CustomerOrderHistory | null = null;
    const phone = order.shippingAddress.phone;
    if (phone) {
      try {
        history = await this.historyFor(phone, order.id);
      } catch (error) {
        this.logger.warn(`Couldn't look up the history for order ${order.id}: ${String(error)}`);
      }
    }
    try {
      await this.email.send(
        newOrderEmail(order, {
          to: this.config.orderNotificationEmails,
          adminUrl: this.config.adminUrl,
          history,
        }),
      );
    } catch (error) {
      this.logger.error(
        `Couldn't send the new-order email for order ${order.id}: ${String(error)}`,
      );
    }
  }

  /** Tells the staff what this order took down to their low-stock level. */
  private async warnLowStock(items: RanLow[], threshold: number): Promise<void> {
    try {
      await this.email.send(
        lowStockEmail(items, {
          to: this.config.orderNotificationEmails,
          adminUrl: this.config.adminUrl,
          threshold,
        }),
      );
    } catch (error) {
      this.logger.error(`Couldn't send the low-stock email: ${String(error)}`);
    }
  }

  /** Tells the customer their order moved on (confirmed, shipped, delivered, cancelled). */
  private async sendStatusEmail(order: Order): Promise<void> {
    const kind = statusEmailKind(order.status);
    if (!kind) return;
    try {
      const message = orderStatusEmail(order, {
        contact: await this.storeContact.get(),
        storeUrl: this.config.storeUrl,
        wording: await this.wording.forKind(kind),
      });
      if (message) await this.email.send(message);
    } catch (error) {
      this.logger.error(
        `Couldn't send the ${order.status} email for order ${order.id}: ${String(error)}`,
      );
    }
  }

  private async sendConfirmation(order: Order, accessToken: string | undefined): Promise<void> {
    try {
      await this.email.send(
        orderConfirmationEmail(order, {
          contact: await this.storeContact.get(),
          storeUrl: this.config.storeUrl,
          accessToken,
          wording: await this.wording.forKind("ORDER_PLACED"),
        }),
      );
    } catch (error) {
      this.logger.error(
        `Couldn't send the confirmation email for order ${order.id}: ${String(error)}`,
      );
    }
  }

  /**
   * A CUSTOMER caller is always forced to their own orders regardless of
   * `query.userId` -- the same "query param isn't trusted for
   * authorization" rule `ProductsService.findMany`'s `status` filter
   * follows. Only an ADMIN/SUPER_ADMIN caller may see every order or scope
   * to a specific customer. Anyone may narrow to one status.
   */
  async findOrders(
    callerId: string,
    callerIsStaff: boolean,
    query: OrderQuery,
  ): Promise<PaginatedResult<Order>> {
    const { page, pageSize, status } = query;
    const userId = callerIsStaff ? query.userId : callerId;
    const where: Prisma.OrderWhereInput = {
      ...(userId ? { userId } : {}),
      ...(status ? { status } : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.order.findMany({
        where,
        include: ORDER_INCLUDE,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.order.count({ where }),
    ]);

    return { items: items.map(toOrder), total, page, pageSize };
  }

  /**
   * Staff may look up any order, a customer only their own, and a guest
   * only the order their token was issued for. Every miss is a 404, so an
   * order's existence isn't revealed to someone who can't see it.
   */
  async findOrder(viewer: OrderViewer, orderId: string): Promise<Order> {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: ORDER_INCLUDE,
    });

    if (!order || !canAccess(viewer, order)) {
      throw new NotFoundException("Order not found");
    }

    return toOrder(order);
  }

  /**
   * "Track your order", open to anyone: matched on the mobile number (an
   * indexed column) and the last 8 hex digits of the id, which is the order
   * number shoppers see. Both must match, and every miss gets the same
   * answer. Returns progress and contents only -- nothing personal.
   */
  async trackOrder(input: TrackOrderInput): Promise<OrderTracking> {
    const order = await this.prisma.order.findFirst({
      where: { shippingPhone: input.phone, id: { endsWith: input.reference } },
      include: { items: true },
    });

    if (!order) {
      throw new NotFoundException("We couldn't find an order with that number and mobile number.");
    }

    return toOrderTracking(order);
  }

  /** Staff-only: how the other orders sent to this order's mobile number turned out. */
  /**
   * Records money paid back on a delivered order (staff only), and puts the
   * lines that came back into stock. Never more than is left to refund, nor
   * more units than are left to come back. Two staff recording at once:
   * the order's refundedTotal (and each line's returnedQuantity) is saved
   * only if unchanged since it was read, so the second one is refused
   * rather than over-refunding. The customer is emailed once it's saved.
   */
  async recordRefund(orderId: string, input: RefundInput, recordedById: string): Promise<Order> {
    const amount = new Prisma.Decimal(input.amount);

    const saved = await this.prisma.$transaction(async (tx) => {
      const order = await tx.order.findUnique({ where: { id: orderId }, include: ORDER_INCLUDE });
      if (!order) throw new NotFoundException("Order not found");
      // Cash on delivery: only a delivered order was ever paid.
      if (order.status !== "DELIVERED" || order.paymentStatus !== "PAID") {
        throw new ConflictException("Only a delivered, paid order can be refunded");
      }

      const left = order.total.minus(order.refundedTotal);
      if (amount.greaterThan(left)) {
        throw new ConflictException(`That's more than the ${formatRupees(left)} left to refund`);
      }
      const returned = input.items.map((back) => {
        const line = order.items.find((item) => item.id === back.orderItemId);
        if (!line) throw new BadRequestException("That item isn't part of this order");
        const canComeBack = line.quantity - line.returnedQuantity;
        if (back.quantity > canComeBack) {
          throw new ConflictException(
            `Only ${canComeBack} × ${line.productName} can still come back`,
          );
        }
        return { line, quantity: back.quantity };
      });

      const totalSaved = await tx.order.updateMany({
        where: { id: order.id, refundedTotal: order.refundedTotal },
        data: { refundedTotal: order.refundedTotal.plus(amount) },
      });
      if (totalSaved.count === 0) throw new RefundRacedException();

      for (const { line, quantity } of returned) {
        const lineSaved = await tx.orderItem.updateMany({
          where: { id: line.id, returnedQuantity: line.returnedQuantity },
          data: { returnedQuantity: { increment: quantity } },
        });
        if (lineSaved.count === 0) throw new RefundRacedException();
        // Restoring stock is safe to apply whatever else changed the row.
        await tx.inventory.updateMany({
          where: line.variantId ? { variantId: line.variantId } : { productId: line.productId },
          data: { quantityAvailable: { increment: quantity }, version: { increment: 1 } },
        });
      }

      await tx.refund.create({
        data: {
          orderId: order.id,
          amount,
          method: input.method,
          reference: input.reference,
          recordedById,
          items: {
            create: returned.map(({ line, quantity }) => ({ orderItemId: line.id, quantity })),
          },
        },
      });

      return tx.order.findUniqueOrThrow({ where: { id: order.id }, include: ORDER_INCLUDE });
    });

    const order = toOrder(saved);
    // Only once it's saved; a mail problem never undoes a refund.
    void this.sendRefundEmail(order);
    return order;
  }

  /** Tells the customer their latest refund is on its way. */
  private async sendRefundEmail(order: Order): Promise<void> {
    const refund = order.refunds.at(-1);
    if (!refund) return;
    try {
      await this.email.send(
        refundEmail(order, refund, {
          contact: await this.storeContact.get(),
          storeUrl: this.config.storeUrl,
          wording: await this.wording.forKind("REFUND_SENT"),
        }),
      );
    } catch (error) {
      this.logger.error(`Couldn't send the refund email for order ${order.id}: ${String(error)}`);
    }
  }

  async customerHistory(orderId: string): Promise<CustomerOrderHistory> {
    const order = await this.prisma.order.findUnique({ where: { id: orderId } });
    if (!order) {
      throw new NotFoundException("Order not found");
    }

    return order.shippingPhone
      ? this.historyFor(order.shippingPhone, orderId)
      : { phone: null, orders: 0, delivered: 0, cancelled: 0, returned: 0 };
  }

  /**
   * Whether a new order to `phone` can skip the confirmation call: the
   * setting is on, and the number has a clean record -- at least one order
   * delivered, none refused or cancelled. If the history can't be looked
   * up, the order simply waits for staff, as every order used to.
   */
  private async shouldAutoConfirm(phone: string | undefined): Promise<boolean> {
    if (!phone) return false;
    const settings = await this.checkoutSettings.get();
    if (!settings.autoConfirmTrusted) return false;
    try {
      return hasCleanRecord(await this.historyFor(phone));
    } catch (error) {
      this.logger.warn(`Couldn't look up ${phone}'s history to auto-confirm: ${String(error)}`);
      return false;
    }
  }

  /** How the orders to `phone` (other than `excludeOrderId`, if given) turned out. */
  private async historyFor(phone: string, excludeOrderId?: string): Promise<CustomerOrderHistory> {
    const history: CustomerOrderHistory = {
      phone,
      orders: 0,
      delivered: 0,
      cancelled: 0,
      returned: 0,
    };
    const groups = await this.prisma.order.groupBy({
      by: ["status"],
      where: excludeOrderId
        ? { shippingPhone: phone, id: { not: excludeOrderId } }
        : { shippingPhone: phone },
      _count: { _all: true },
    });
    for (const group of groups) {
      const count = group._count._all;
      history.orders += count;
      if (group.status === "DELIVERED") history.delivered += count;
      if (group.status === "CANCELLED") history.cancelled += count;
      if (group.status === "RETURNED") history.returned += count;
    }
    return history;
  }

  /**
   * The customer's (or guest's) own cancel, allowed until the order ships.
   * Restores stock.
   */
  async cancelOrder(canceller: OrderCanceller, orderId: string): Promise<Order> {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: ORDER_INCLUDE,
    });

    const viewer: OrderViewer =
      "token" in canceller ? canceller : { userId: canceller.userId, isStaff: false };
    if (!order || !canAccess(viewer, order)) {
      throw new NotFoundException("Order not found");
    }

    if (!CUSTOMER_CANCELLABLE.includes(order.status)) {
      throw new NotCancellableException();
    }

    return this.applyMove(order, "CANCELLED", () => new NotCancellableException());
  }

  /**
   * Admin-only (enforced by `@Roles(...)` on the controller): moves an
   * order along ALLOWED_MOVES -- confirm, ship, deliver, or take it off the
   * road by cancelling (before shipping) or recording a return (after).
   * Cancelling and returning put the stock back; delivering a
   * cash-on-delivery order marks it paid.
   */
  async updateStatus(orderId: string, targetStatus: OrderStatus): Promise<Order> {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: ORDER_INCLUDE,
    });

    if (!order) {
      throw new NotFoundException("Order not found");
    }

    const allowed = ALLOWED_MOVES[order.status];
    if (!allowed.includes(targetStatus)) {
      throw new ConflictException(
        allowed.length > 0
          ? `Can't move an order from "${order.status}" to "${targetStatus}" -- it can go to ${allowed.map((status) => `"${status}"`).join(" or ")}`
          : `The order is "${order.status}", which has no further status to move to`,
      );
    }

    return this.applyMove(
      order,
      targetStatus,
      () =>
        new ConflictException("Order changed while you were updating it -- refetch and try again"),
    );
  }

  /**
   * Applies an already-validated move, guarded on the status just read: if
   * the order moved in between (a concurrent cancel, or another admin's
   * identical update), the update matches no row and `onRaced`'s exception
   * is thrown instead of silently overwriting -- e.g. turning a CANCELLED
   * order, whose stock was already restored, into CONFIRMED.
   *
   * The conditional update runs first so it takes the order row's lock: of
   * two concurrent cancels, the second waits, then matches no row and
   * throws before restoring any stock, so stock is restored exactly once.
   */
  private async applyMove(
    order: Prisma.OrderGetPayload<{ include: typeof ORDER_INCLUDE }>,
    targetStatus: OrderStatus,
    onRaced: () => Error,
  ): Promise<Order> {
    const data: Prisma.OrderUpdateInput = { status: targetStatus };
    if (targetStatus === "DELIVERED" && order.paymentMethod === "CASH_ON_DELIVERY") {
      data.paymentStatus = "PAID";
    }
    // When it arrived: the review reminder goes out a few days later.
    if (targetStatus === "DELIVERED") {
      data.deliveredAt = new Date();
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const moved = await tx.order
        .update({
          where: { id: order.id, status: order.status },
          data,
          include: ORDER_INCLUDE,
        })
        .catch(whenNoRowMatched(onRaced));

      if (RESTOCKS.includes(targetStatus)) {
        // No version guard needed here -- unlike a decrement, restoring
        // stock is commutative: it's always safe to apply regardless of
        // what else has happened to the row in the meantime.
        for (const item of order.items) {
          await tx.inventory.updateMany({
            where: item.variantId ? { variantId: item.variantId } : { productId: item.productId },
            data: { quantityAvailable: { increment: item.quantity }, version: { increment: 1 } },
          });
        }
      }

      return moved;
    });

    const moved = toOrder(updated);
    // Only once the move is saved; a mail problem never undoes it.
    void this.sendStatusEmail(moved);
    return moved;
  }
}

/**
 * For a `.catch()` on an update guarded by a `where` beyond the id (e.g. on
 * status): Prisma reports "no row matched" as P2025. Turn that into the
 * given domain exception; rethrow anything else unchanged.
 */
function whenNoRowMatched(toException: () => Error): (error: unknown) => never {
  return (error) => {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
      throw toException();
    }
    throw error;
  };
}

class NotCancellableException extends ForbiddenException {
  constructor() {
    super("Only an order that hasn't shipped yet can be cancelled");
  }
}

/** Where staff may move an order from each status. PLACED is only ever the starting point. */
/** Delivered before, and never refused or cancelled: trusted to skip the confirmation call. */
function hasCleanRecord(history: CustomerOrderHistory): boolean {
  return history.delivered > 0 && history.returned === 0 && history.cancelled === 0;
}

/** Another refund was saved on the same order between reading and saving this one. */
class RefundRacedException extends ConflictException {
  constructor() {
    super("Someone else just recorded a refund for this order — reload it and check.");
  }
}

const ALLOWED_MOVES: Record<OrderStatus, OrderStatus[]> = {
  PLACED: ["CONFIRMED", "CANCELLED"],
  CONFIRMED: ["SHIPPED", "CANCELLED"],
  SHIPPED: ["DELIVERED", "RETURNED"],
  DELIVERED: [],
  CANCELLED: [],
  RETURNED: [],
};

/** Customers (and guests) may cancel until the parcel leaves. */
const CUSTOMER_CANCELLABLE: OrderStatus[] = ["PLACED", "CONFIRMED"];

/** Moves that bring the goods back into stock. */
const RESTOCKS: OrderStatus[] = ["CANCELLED", "RETURNED"];

function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

function canAccess(
  viewer: OrderViewer,
  order: { userId: string | null; guestAccessTokenHash: string | null },
): boolean {
  if ("token" in viewer) {
    if (!order.guestAccessTokenHash) return false;
    const given = Buffer.from(sha256(viewer.token), "hex");
    return timingSafeEqual(given, Buffer.from(order.guestAccessTokenHash, "hex"));
  }
  return viewer.isStaff || order.userId === viewer.userId;
}

function assertWithinCashOnDeliveryLimit(
  total: Prisma.Decimal,
  limit: Prisma.Decimal | null,
): void {
  if (limit !== null && total.greaterThan(limit)) {
    throw new BadRequestException(
      `Cash on delivery is available on orders up to ${formatRupees(limit)}. Please remove some items.`,
    );
  }
}
