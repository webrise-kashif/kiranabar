import { createHash } from "node:crypto";
import { BadRequestException, ConflictException, NotFoundException } from "@nestjs/common";
import type { CheckoutInput, OrderQuery } from "@kiranabar/validation";
import type { Cart as CartType } from "@kiranabar/types";
import { Prisma } from "@prisma/client";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CartService } from "../cart/cart.service";
import type { PrismaService } from "../prisma/prisma.service";
import type { AppConfigService } from "../config/app-config.service";
import type { EmailService } from "../email/email.service";
import type { CheckoutSettingsService } from "../settings/checkout-settings.service";
import { DEFAULT_EMAIL_WORDING } from "../settings/email-wording";
import type { EmailWordingService } from "../settings/email-wording.service";
import { DEFAULT_STORE_CONTACT } from "../email/store-details";
import type { StoreContactService } from "../settings/store-contact.service";
import { OrdersService } from "./orders.service";

const SHIPPING_ADDRESS: CheckoutInput["shippingAddress"] = {
  recipientName: "Ayesha Khan",
  phone: "+923001234567",
  line1: "12 Mall Road",
  line2: undefined,
  city: "Lahore",
  state: "Punjab",
  postalCode: undefined,
  country: "PK",
};

const CHECKOUT: CheckoutInput = {
  shippingAddress: SHIPPING_ADDRESS,
  paymentMethod: "CASH_ON_DELIVERY",
};

const CUSTOMER = { userId: "user-1", email: "ayesha@example.com" };

const CART_WITH_ITEM: CartType = {
  id: "cart-1",
  currency: "PKR",
  subtotal: "40.00",
  shippingFee: "0.00",
  total: "40.00",
  freeShippingThreshold: null,
  items: [
    {
      productId: "prod-1",
      product: {
        id: "prod-1",
        name: "Classic Tee",
        slug: "classic-tee",
        price: "20.00",
        salePrice: null,
        currency: "PKR",
        status: "ACTIVE",
        image: null,
      },
      variantId: null,
      variant: null,
      quantity: 2,
      unitPrice: "20.00",
      lineTotal: "40.00",
    },
  ],
};

const CART_WITH_VARIANT_ITEM: CartType = {
  ...CART_WITH_ITEM,
  items: [
    {
      ...CART_WITH_ITEM.items[0]!,
      variantId: "var-1",
      variant: {
        id: "var-1",
        sku: "TSHIRT-001-RED-M",
        attributes: { color: "Red", size: "M" },
        price: "22.00",
        salePrice: null,
        status: "ACTIVE",
      },
    },
  ],
};

const DB_VARIANT = {
  id: "var-1",
  productId: "prod-1",
  sku: "TSHIRT-001-RED-M",
  status: "ACTIVE",
  price: new Prisma.Decimal("22.00"),
  salePrice: null,
  attributes: { color: "Red", size: "M" },
  inventory: { quantityAvailable: 2, version: 0 },
};

const DB_PRODUCT = {
  id: "prod-1",
  name: "Classic Tee",
  sku: "TSHIRT-001",
  status: "ACTIVE",
  price: new Prisma.Decimal("20.00"),
  salePrice: null,
  inventory: { quantityAvailable: 5, version: 0 },
};

function buildOrderRow(overrides: Record<string, unknown> = {}) {
  return {
    id: "order-1",
    userId: "user-1",
    email: "ayesha@example.com",
    guestAccessTokenHash: null,
    status: "PLACED",
    autoConfirmed: false,
    paymentMethod: "CASH_ON_DELIVERY",
    paymentStatus: "UNPAID",
    subtotal: new Prisma.Decimal("40.00"),
    shippingFee: new Prisma.Decimal("0"),
    total: new Prisma.Decimal("40.00"),
    currency: "PKR",
    shippingRecipientName: "Ayesha Khan",
    shippingLine1: "12 Mall Road",
    shippingLine2: null,
    shippingCity: "Lahore",
    shippingState: "Punjab",
    shippingPostalCode: null,
    shippingCountry: "PK",
    shippingPhone: "+923001234567",
    billingName: null,
    billingLine1: null,
    billingLine2: null,
    billingCity: null,
    billingState: null,
    billingPostalCode: null,
    billingCountry: null,
    billingPhone: null,
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    updatedAt: new Date("2026-01-01T00:00:00.000Z"),
    refundedTotal: new Prisma.Decimal("0"),
    refunds: [],
    items: [
      {
        id: "item-1",
        productId: "prod-1",
        productName: "Classic Tee",
        productSku: "TSHIRT-001",
        variantId: null,
        variantSku: null,
        variantAttributes: null,
        unitPrice: new Prisma.Decimal("20.00"),
        quantity: 2,
        lineTotal: new Prisma.Decimal("40.00"),
        returnedQuantity: 0,
      },
    ],
    ...overrides,
  };
}

function buildPrismaMock() {
  const tx = {
    product: { findUnique: vi.fn() },
    productVariant: { findUnique: vi.fn() },
    inventory: { updateMany: vi.fn() },
    order: {
      create: vi.fn(),
      update: vi.fn(),
      findUnique: vi.fn(),
      findUniqueOrThrow: vi.fn(),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
    orderItem: { updateMany: vi.fn().mockResolvedValue({ count: 1 }) },
    refund: { create: vi.fn() },
    cart: { deleteMany: vi.fn() },
  };

  return {
    tx,
    order: {
      findFirst: vi.fn(),
      findMany: vi.fn(),
      count: vi.fn(),
      findUnique: vi.fn(),
      update: vi.fn(),
      groupBy: vi.fn().mockResolvedValue([]),
    },
    $transaction: vi.fn(async (cb: (txArg: typeof tx) => unknown) => cb(tx)),
  };
}

function buildCartServiceMock() {
  return { getCart: vi.fn() };
}

const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");

/** No delivery fee and no cash-on-delivery limit unless a test says otherwise. */
function buildSettingsMock() {
  return {
    get: vi.fn().mockResolvedValue({
      shippingFee: "0.00",
      freeShippingThreshold: null,
      cashOnDeliveryLimit: null,
      autoConfirmTrusted: true,
      lowStockThreshold: 5,
    }),
    quote: vi.fn((subtotal: Prisma.Decimal) =>
      Promise.resolve({
        shippingFee: new Prisma.Decimal(0),
        total: subtotal,
        freeShippingThreshold: null,
        cashOnDeliveryLimit: null as Prisma.Decimal | null,
      }),
    ),
  };
}

const P2025 = () =>
  new Prisma.PrismaClientKnownRequestError("No record was found for an update.", {
    code: "P2025",
    clientVersion: "test",
  });

describe("OrdersService", () => {
  let prisma: ReturnType<typeof buildPrismaMock>;
  let cartService: ReturnType<typeof buildCartServiceMock>;
  let settings: ReturnType<typeof buildSettingsMock>;
  let email: { send: ReturnType<typeof vi.fn> };
  let wording: { forKind: ReturnType<typeof vi.fn> };
  let storeContact: { get: ReturnType<typeof vi.fn> };
  let service: OrdersService;

  beforeEach(() => {
    prisma = buildPrismaMock();
    cartService = buildCartServiceMock();
    settings = buildSettingsMock();
    email = { send: vi.fn().mockResolvedValue(undefined) };
    // Staff haven't changed any wording: every email uses the default.
    wording = {
      forKind: vi.fn((kind: keyof typeof DEFAULT_EMAIL_WORDING) =>
        Promise.resolve(DEFAULT_EMAIL_WORDING[kind]),
      ),
    };
    storeContact = { get: vi.fn().mockResolvedValue(DEFAULT_STORE_CONTACT) };
    service = new OrdersService(
      prisma as unknown as PrismaService,
      cartService as unknown as CartService,
      settings as unknown as CheckoutSettingsService,
      email as unknown as EmailService,
      {
        storeUrl: "https://kiranabar.pk",
        adminUrl: "https://admin.kiranabar.pk",
        orderNotificationEmails: ["orders@kiranabar.pk"],
      } as AppConfigService,
      wording as unknown as EmailWordingService,
      storeContact as unknown as StoreContactService,
    );
  });

  /** A cart with one in-stock line, ready for a successful checkout. */
  function readyToCheckOut() {
    cartService.getCart.mockResolvedValue(CART_WITH_ITEM);
    prisma.tx.product.findUnique.mockResolvedValue(DB_PRODUCT);
    prisma.tx.inventory.updateMany.mockResolvedValue({ count: 1 });
    prisma.tx.order.create.mockResolvedValue(buildOrderRow());
  }

  describe("recording a refund", () => {
    const DELIVERED = () => buildOrderRow({ status: "DELIVERED", paymentStatus: "PAID" });
    const REFUND = {
      amount: "20",
      method: "JAZZCASH" as const,
      reference: "TX-1",
      items: [{ orderItemId: "item-1", quantity: 1 }],
    };
    const AFTER = () =>
      buildOrderRow({
        status: "DELIVERED",
        paymentStatus: "PAID",
        refundedTotal: new Prisma.Decimal("20"),
        refunds: [
          {
            id: "refund-1",
            orderId: "order-1",
            amount: new Prisma.Decimal("20"),
            method: "JAZZCASH",
            reference: "TX-1",
            recordedById: "staff-1",
            createdAt: new Date("2026-01-05T00:00:00.000Z"),
            items: [{ id: "ri-1", refundId: "refund-1", orderItemId: "item-1", quantity: 1 }],
          },
        ],
        items: [{ ...buildOrderRow().items[0], returnedQuantity: 1 }],
      });

    it("records it, puts the items that came back into stock, and returns the order", async () => {
      prisma.tx.order.findUnique.mockResolvedValue(DELIVERED());
      prisma.tx.order.findUniqueOrThrow.mockResolvedValue(AFTER());

      const order = await service.recordRefund("order-1", REFUND, "staff-1");

      // Saved only if no other refund got in first.
      const [saved] = prisma.tx.order.updateMany.mock.calls[0]! as [
        {
          where: { id: string; refundedTotal: Prisma.Decimal };
          data: { refundedTotal: Prisma.Decimal };
        },
      ];
      expect(saved.where.id).toBe("order-1");
      expect(saved.where.refundedTotal.toFixed(2)).toBe("0.00");
      expect(saved.data.refundedTotal.toFixed(2)).toBe("20.00");
      expect(prisma.tx.orderItem.updateMany).toHaveBeenCalledWith({
        where: { id: "item-1", returnedQuantity: 0 },
        data: { returnedQuantity: { increment: 1 } },
      });
      expect(prisma.tx.inventory.updateMany).toHaveBeenCalledWith({
        where: { productId: "prod-1" },
        data: { quantityAvailable: { increment: 1 }, version: { increment: 1 } },
      });
      expect(prisma.tx.refund.create).toHaveBeenCalledWith({
        data: {
          orderId: "order-1",
          amount: new Prisma.Decimal("20"),
          method: "JAZZCASH",
          reference: "TX-1",
          recordedById: "staff-1",
          items: { create: [{ orderItemId: "item-1", quantity: 1 }] },
        },
      });
      expect(order.refundedTotal).toBe("20.00");
      expect(order.items[0]).toMatchObject({ id: "item-1", returnedQuantity: 1 });
      expect(order.refunds).toEqual([
        {
          id: "refund-1",
          amount: "20.00",
          method: "JAZZCASH",
          reference: "TX-1",
          items: [{ orderItemId: "item-1", quantity: 1 }],
          createdAt: "2026-01-05T00:00:00.000Z",
        },
      ]);
    });

    it("puts a variant back into its own stock", async () => {
      const withVariant = DELIVERED();
      withVariant.items[0] = { ...withVariant.items[0]!, variantId: "var-1" } as never;
      prisma.tx.order.findUnique.mockResolvedValue(withVariant);
      prisma.tx.order.findUniqueOrThrow.mockResolvedValue(AFTER());

      await service.recordRefund("order-1", REFUND, "staff-1");

      expect(prisma.tx.inventory.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { variantId: "var-1" } }),
      );
    });

    it("doesn't find an order that isn't there", async () => {
      prisma.tx.order.findUnique.mockResolvedValue(null);

      await expect(service.recordRefund("nope", REFUND, "staff-1")).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it.each([
      ["not delivered yet", { status: "SHIPPED", paymentStatus: "UNPAID" }],
      ["refused at the door", { status: "RETURNED", paymentStatus: "UNPAID" }],
    ])("refuses an order %s -- nothing was paid", async (_label, overrides) => {
      prisma.tx.order.findUnique.mockResolvedValue(buildOrderRow(overrides));

      const attempt = service.recordRefund("order-1", REFUND, "staff-1");

      await expect(attempt).rejects.toBeInstanceOf(ConflictException);
      await expect(attempt).rejects.toThrow("Only a delivered, paid order can be refunded");
      expect(prisma.tx.refund.create).not.toHaveBeenCalled();
    });

    it("refuses more than is left to refund", async () => {
      prisma.tx.order.findUnique.mockResolvedValue(
        buildOrderRow({
          status: "DELIVERED",
          paymentStatus: "PAID",
          refundedTotal: new Prisma.Decimal("30"),
        }),
      );

      const attempt = service.recordRefund("order-1", REFUND, "staff-1");

      await expect(attempt).rejects.toBeInstanceOf(ConflictException);
      await expect(attempt).rejects.toThrow("That's more than the Rs 10 left to refund");
      expect(prisma.tx.order.updateMany).not.toHaveBeenCalled();
    });

    it("refuses an item that isn't part of the order", async () => {
      prisma.tx.order.findUnique.mockResolvedValue(DELIVERED());

      const attempt = service.recordRefund(
        "order-1",
        { ...REFUND, items: [{ orderItemId: "someone-elses", quantity: 1 }] },
        "staff-1",
      );

      await expect(attempt).rejects.toBeInstanceOf(BadRequestException);
      await expect(attempt).rejects.toThrow("That item isn't part of this order");
    });

    it("refuses returning more units than are left to come back", async () => {
      const row = DELIVERED();
      row.items[0] = { ...row.items[0]!, returnedQuantity: 1 } as never;
      prisma.tx.order.findUnique.mockResolvedValue(row);

      const attempt = service.recordRefund(
        "order-1",
        { ...REFUND, items: [{ orderItemId: "item-1", quantity: 2 }] },
        "staff-1",
      );

      await expect(attempt).rejects.toBeInstanceOf(ConflictException);
      await expect(attempt).rejects.toThrow("Only 1 × Classic Tee can still come back");
    });

    it.each([
      ["the order's refunded total", "order"],
      ["an item's returned quantity", "orderItem"],
    ] as const)(
      "gives up when someone else recorded a refund first (%s changed)",
      async (_label, table) => {
        prisma.tx.order.findUnique.mockResolvedValue(DELIVERED());
        prisma.tx[table].updateMany.mockResolvedValue({ count: 0 });

        const attempt = service.recordRefund("order-1", REFUND, "staff-1");

        await expect(attempt).rejects.toBeInstanceOf(ConflictException);
        await expect(attempt).rejects.toThrow(
          "Someone else just recorded a refund for this order — reload it and check.",
        );
        expect(prisma.tx.refund.create).not.toHaveBeenCalled();
      },
    );

    it("emails the customer that their refund is on its way, once it's saved", async () => {
      prisma.tx.order.findUnique.mockResolvedValue(DELIVERED());
      prisma.tx.order.findUniqueOrThrow.mockResolvedValue(AFTER());

      await service.recordRefund("order-1", REFUND, "staff-1");

      await vi.waitFor(() => expect(email.send).toHaveBeenCalledTimes(1));
      expect(wording.forKind).toHaveBeenCalledWith("REFUND_SENT");
      const [message] = email.send.mock.calls[0]! as [{ to: string; text: string }];
      expect(message.to).toBe("ayesha@example.com");
      expect(message.text).toContain("Rs 20");
      expect(message.text).toContain("JazzCash");
    });

    it("keeps the refund even when the email can't be sent", async () => {
      prisma.tx.order.findUnique.mockResolvedValue(DELIVERED());
      prisma.tx.order.findUniqueOrThrow.mockResolvedValue(AFTER());
      email.send.mockRejectedValue(new Error("SMTP down"));

      await expect(service.recordRefund("order-1", REFUND, "staff-1")).resolves.toMatchObject({
        refundedTotal: "20.00",
      });
    });
  });

  describe("warning staff when stock runs low", () => {
    /** Checkout of the cart's 2 Classic Tees, with this many in stock first. */
    async function checkOutWithStock(quantityAvailable: number) {
      readyToCheckOut();
      prisma.tx.product.findUnique.mockResolvedValue({
        ...DB_PRODUCT,
        inventory: { quantityAvailable, version: 0 },
      });
      await service.checkout(CUSTOMER, CHECKOUT);
    }
    const subjects = () =>
      email.send.mock.calls.map(([message]) => (message as { subject: string }).subject);

    it("emails the staff when an order takes an item down to the warning level", async () => {
      await checkOutWithStock(6);

      await vi.waitFor(() => expect(subjects()).toContain("Running low: Classic Tee — 4 left"));
      const warning = email.send.mock.calls
        .map(([message]) => message as { to: string; subject: string })
        .find((message) => message.subject.startsWith("Running low"))!;
      expect(warning.to).toBe("orders@kiranabar.pk");
    });

    it("says when an order sells an item out", async () => {
      await checkOutWithStock(2);

      await vi.waitFor(() => expect(subjects()).toContain("Sold out: Classic Tee"));
    });

    it("doesn't warn again while it was already at the level or below", async () => {
      await checkOutWithStock(5);

      // The customer's confirmation and the store's new-order email only.
      await vi.waitFor(() => expect(email.send).toHaveBeenCalledTimes(2));
      await new Promise((resolve) => setTimeout(resolve, 20));
      expect(subjects().some((subject) => /Running low|Sold out/.test(subject))).toBe(false);
    });

    it("uses the level staff chose in the settings", async () => {
      settings.get.mockResolvedValue({
        shippingFee: "0.00",
        freeShippingThreshold: null,
        cashOnDeliveryLimit: null,
        autoConfirmTrusted: true,
        lowStockThreshold: 10,
      });

      await checkOutWithStock(11);

      await vi.waitFor(() => expect(subjects()).toContain("Running low: Classic Tee — 9 left"));
    });

    it("still takes the order when the warning can't be sent", async () => {
      email.send.mockImplementation((message: { subject: string }) =>
        message.subject.startsWith("Running low")
          ? Promise.reject(new Error("SMTP down"))
          : Promise.resolve(),
      );

      await expect(checkOutWithStock(6)).resolves.toBeUndefined();
      expect(prisma.tx.order.create).toHaveBeenCalled();
    });
  });

  describe("confirming returning customers automatically", () => {
    /** How earlier orders to the checkout's number turned out. */
    function history(
      counts: Partial<Record<"DELIVERED" | "CANCELLED" | "RETURNED" | "SHIPPED", number>>,
    ) {
      prisma.order.groupBy.mockResolvedValue(
        Object.entries(counts).map(([status, count]) => ({ status, _count: { _all: count } })),
      );
    }
    const createdWith = () =>
      (prisma.tx.order.create.mock.calls[0]![0] as { data: Record<string, unknown> }).data;

    it("confirms an order straight away when its number has a clean record", async () => {
      readyToCheckOut();
      history({ DELIVERED: 2, SHIPPED: 1 });

      await service.checkout(CUSTOMER, CHECKOUT);

      expect(prisma.order.groupBy).toHaveBeenCalledWith(
        expect.objectContaining({ where: { shippingPhone: "+923001234567" } }),
      );
      expect(createdWith()).toMatchObject({ status: "CONFIRMED", autoConfirmed: true });
    });

    it.each([
      ["a new number", {}],
      ["a number with a refused parcel", { DELIVERED: 3, RETURNED: 1 }],
      ["a number with a cancelled order", { DELIVERED: 3, CANCELLED: 1 }],
      ["a number whose orders haven't arrived yet", { SHIPPED: 1 }],
    ])("leaves %s for staff to confirm by phone", async (_label, counts) => {
      readyToCheckOut();
      history(counts);

      await service.checkout(CUSTOMER, CHECKOUT);

      expect(createdWith()).toMatchObject({ status: "PLACED", autoConfirmed: false });
    });

    it("leaves every order for staff to confirm when the setting is off", async () => {
      readyToCheckOut();
      history({ DELIVERED: 5 });
      settings.get.mockResolvedValue({
        shippingFee: "0.00",
        freeShippingThreshold: null,
        cashOnDeliveryLimit: null,
        autoConfirmTrusted: false,
      });

      await service.checkout(CUSTOMER, CHECKOUT);

      // Five delivered orders, yet still left for a call: the setting decides.
      expect(createdWith()).toMatchObject({ status: "PLACED", autoConfirmed: false });
    });

    it("still takes the order, for staff to confirm, when the history can't be looked up", async () => {
      readyToCheckOut();
      prisma.order.groupBy.mockRejectedValue(new Error("database hiccup"));

      await service.checkout(CUSTOMER, CHECKOUT);

      expect(createdWith()).toMatchObject({ status: "PLACED", autoConfirmed: false });
    });

    it("returns the order marked as confirmed automatically", async () => {
      readyToCheckOut();
      prisma.tx.order.create.mockResolvedValue(
        buildOrderRow({ status: "CONFIRMED", autoConfirmed: true }),
      );
      history({ DELIVERED: 1 });

      const placed = await service.checkout(CUSTOMER, CHECKOUT);

      expect(placed).toMatchObject({ status: "CONFIRMED", autoConfirmed: true });
    });

    it('sends the order confirmation only -- no separate "confirmed" email', async () => {
      readyToCheckOut();
      prisma.tx.order.create.mockResolvedValue(
        buildOrderRow({ status: "CONFIRMED", autoConfirmed: true }),
      );
      history({ DELIVERED: 1 });

      await service.checkout(CUSTOMER, CHECKOUT);

      await vi.waitFor(() => expect(email.send).toHaveBeenCalledTimes(2));
      const subjects = email.send.mock.calls.map(
        ([message]) => (message as { subject: string }).subject,
      );
      expect(subjects).toContain("We've received your order #ORDER1");
      expect(subjects.some((subject) => subject.includes("is confirmed"))).toBe(false);
    });
  });

  describe("checkout", () => {
    it("rejects an empty cart", async () => {
      cartService.getCart.mockResolvedValue({ ...CART_WITH_ITEM, id: null, items: [] });

      await expect(service.checkout(CUSTOMER, CHECKOUT)).rejects.toThrow("Cart is empty");
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it("rejects when requested quantity exceeds available stock", async () => {
      cartService.getCart.mockResolvedValue(CART_WITH_ITEM);
      prisma.tx.product.findUnique.mockResolvedValue({
        ...DB_PRODUCT,
        inventory: { quantityAvailable: 1, version: 0 },
      });

      await expect(service.checkout(CUSTOMER, CHECKOUT)).rejects.toThrow(/Not enough stock/);
      expect(prisma.tx.order.create).not.toHaveBeenCalled();
    });

    it("rejects with a conflict when the inventory version is stale", async () => {
      cartService.getCart.mockResolvedValue(CART_WITH_ITEM);
      prisma.tx.product.findUnique.mockResolvedValue(DB_PRODUCT);
      prisma.tx.inventory.updateMany.mockResolvedValue({ count: 0 });

      await expect(service.checkout(CUSTOMER, CHECKOUT)).rejects.toThrow(
        /Stock for "Classic Tee" changed/,
      );
      expect(prisma.tx.order.create).not.toHaveBeenCalled();
    });

    it("creates a cash-on-delivery order for the account, decrements inventory, and clears the cart", async () => {
      readyToCheckOut();

      const result = await service.checkout(CUSTOMER, {
        ...CHECKOUT,
        email: "ignored@example.com",
      });

      expect(cartService.getCart).toHaveBeenCalledWith({ userId: "user-1" });
      expect(prisma.tx.inventory.updateMany).toHaveBeenCalledWith({
        where: { productId: "prod-1", version: 0 },
        data: { quantityAvailable: { decrement: 2 }, version: { increment: 1 } },
      });
      expect(prisma.tx.order.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            userId: "user-1",
            email: "ayesha@example.com",
            guestAccessTokenHash: undefined,
            status: "PLACED",
            paymentMethod: "CASH_ON_DELIVERY",
            currency: "PKR",
            shippingPhone: "+923001234567",
            shippingPostalCode: undefined,
            shippingCountry: "PK",
          }),
        }),
      );
      expect(prisma.tx.cart.deleteMany).toHaveBeenCalledWith({ where: { userId: "user-1" } });
      expect(result.status).toBe("PLACED");
      expect(result.subtotal).toBe("40.00");
      expect(result.isGuest).toBe(false);
      expect(result.accessToken).toBeUndefined();
      // No billing address given: the bill goes to the delivery address.
      expect(result.billingAddress).toBeNull();
      expect(result.items[0]?.lineTotal).toBe("40.00");
    });

    it("records a billing address that's different from delivery", async () => {
      readyToCheckOut();
      // The stored row carries whatever billing fields checkout wrote.
      prisma.tx.order.create.mockImplementation(({ data }: { data: Record<string, unknown> }) =>
        Promise.resolve(
          buildOrderRow(
            // Stored as the database would: an omitted column is null.
            Object.fromEntries(
              Object.entries(data)
                .filter(([key]) => key.startsWith("billing"))
                .map(([key, value]) => [key, value ?? null]),
            ),
          ),
        ),
      );

      const result = await service.checkout(CUSTOMER, {
        ...CHECKOUT,
        billingAddress: {
          recipientName: "Khan Traders",
          line1: "Office 5, Blue Area",
          line2: undefined,
          city: "Islamabad",
          state: "Islamabad Capital Territory",
          postalCode: "44000",
          country: "PK",
          phone: "+923217654321",
        },
      });

      expect(prisma.tx.order.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            billingName: "Khan Traders",
            billingLine1: "Office 5, Blue Area",
            billingLine2: undefined,
            billingCity: "Islamabad",
            billingState: "Islamabad Capital Territory",
            billingPostalCode: "44000",
            billingCountry: "PK",
            billingPhone: "+923217654321",
          }),
        }),
      );
      expect(result.billingAddress).toEqual({
        recipientName: "Khan Traders",
        line1: "Office 5, Blue Area",
        line2: null,
        city: "Islamabad",
        state: "Islamabad Capital Territory",
        postalCode: "44000",
        country: "PK",
        phone: "+923217654321",
      });
    });

    /** The emails checkout handed to the mailer, once both have gone out. */
    async function sentEmails() {
      await vi.waitFor(() => expect(email.send).toHaveBeenCalledTimes(2));
      return email.send.mock.calls.map(
        ([message]) => message as { to: string; subject: string; html: string; replyTo?: string },
      );
    }

    it("emails the customer their confirmation once the order is placed", async () => {
      readyToCheckOut();

      await service.checkout(CUSTOMER, CHECKOUT);

      const message = (await sentEmails()).find((sent) => sent.to === "ayesha@example.com")!;
      expect(message).toBeDefined();
      expect(message.subject).toBe("We've received your order #ORDER1");
      expect(message.html).toContain('href="https://kiranabar.pk/orders/order-1"');
    });

    it("gives the customer the store's saved contact details", async () => {
      storeContact.get.mockResolvedValue({
        ...DEFAULT_STORE_CONTACT,
        whatsapp: "+923009998888",
        email: "hello@kiranabar.pk",
      });
      readyToCheckOut();

      await service.checkout(CUSTOMER, CHECKOUT);

      const message = (await sentEmails()).find((sent) => sent.to === "ayesha@example.com")!;
      expect(message.html).toContain("wa.me/923009998888");
      expect(message.html).toContain("hello@kiranabar.pk");
    });

    it("words the confirmation the way staff set it", async () => {
      wording.forKind.mockImplementation((kind: keyof typeof DEFAULT_EMAIL_WORDING) =>
        Promise.resolve(
          kind === "ORDER_PLACED"
            ? { subject: "Shukriya! Order {order}", heading: "Hi {name}", message: "Got it." }
            : DEFAULT_EMAIL_WORDING[kind],
        ),
      );
      readyToCheckOut();

      await service.checkout(CUSTOMER, CHECKOUT);

      const message = (await sentEmails()).find((sent) => sent.to === "ayesha@example.com")!;
      expect(wording.forKind).toHaveBeenCalledWith("ORDER_PLACED");
      expect(message.subject).toBe("Shukriya! Order #ORDER1");
      expect(message.html).toContain("Hi Ayesha Khan");
    });

    it("gives a guest's confirmation their private order link", async () => {
      readyToCheckOut();
      prisma.tx.order.create.mockResolvedValue(
        buildOrderRow({ userId: null, email: "guest@example.com", guestAccessTokenHash: "h" }),
      );

      const result = await service.checkout(
        { guestToken: "guest-1" },
        { ...CHECKOUT, email: "guest@example.com" },
      );

      const message = (await sentEmails()).find((sent) => sent.to === "guest@example.com")!;
      expect(message).toBeDefined();
      expect(message.html).toContain(`/orders/order-1?token=${result.accessToken}`);
    });

    it("tells the store about the new order, with how the number's earlier orders went", async () => {
      readyToCheckOut();
      prisma.order.groupBy.mockResolvedValue([{ status: "RETURNED", _count: { _all: 2 } }]);

      await service.checkout(CUSTOMER, CHECKOUT);

      const staff = (await sentEmails()).find((sent) => sent.to === "orders@kiranabar.pk")!;
      expect(staff.subject).toBe("New order #ORDER1 — Rs 40 — Ayesha Khan, Lahore");
      expect(staff.replyTo).toBe("ayesha@example.com");
      expect(staff.html).toContain("2 earlier orders from this number");
      expect(staff.html).toContain('href="https://admin.kiranabar.pk/orders/order-1"');
      expect(prisma.order.groupBy).toHaveBeenCalledWith({
        by: ["status"],
        where: { shippingPhone: "+923001234567", id: { not: "order-1" } },
        _count: { _all: true },
      });
    });

    it("still tells the store when the history can't be looked up", async () => {
      readyToCheckOut();
      prisma.order.groupBy.mockRejectedValue(new Error("database busy"));

      await service.checkout(CUSTOMER, CHECKOUT);

      const staff = (await sentEmails()).find((sent) => sent.to === "orders@kiranabar.pk")!;
      expect(staff.html).not.toContain("from this number");
    });

    it("sends each email whatever happens to the other", async () => {
      readyToCheckOut();
      email.send.mockImplementation((message: { to: string }) =>
        message.to === "ayesha@example.com"
          ? Promise.reject(new Error("mailbox full"))
          : Promise.resolve(),
      );

      await expect(service.checkout(CUSTOMER, CHECKOUT)).resolves.toMatchObject({
        status: "PLACED",
      });
      expect((await sentEmails()).map((sent) => sent.to).sort()).toEqual([
        "ayesha@example.com",
        "orders@kiranabar.pk",
      ]);
    });

    it("still places the order when the email can't be sent", async () => {
      readyToCheckOut();
      email.send.mockRejectedValue(new Error("SMTP server unreachable"));

      await expect(service.checkout(CUSTOMER, CHECKOUT)).resolves.toMatchObject({
        status: "PLACED",
      });
    });

    it("sends no email when the order isn't placed", async () => {
      cartService.getCart.mockResolvedValue({ ...CART_WITH_ITEM, id: null, items: [] });

      await expect(service.checkout(CUSTOMER, CHECKOUT)).rejects.toThrow("Cart is empty");
      expect(email.send).not.toHaveBeenCalled();
    });

    it("charges the delivery fee from the store's settings, recording it and the total", async () => {
      readyToCheckOut();
      settings.quote.mockResolvedValue({
        shippingFee: new Prisma.Decimal(250),
        total: new Prisma.Decimal("290.00"),
        freeShippingThreshold: null,
        cashOnDeliveryLimit: null,
      });

      await service.checkout(CUSTOMER, CHECKOUT);

      const { data } = prisma.tx.order.create.mock.calls[0]![0] as {
        data: { subtotal: Prisma.Decimal; shippingFee: Prisma.Decimal; total: Prisma.Decimal };
      };
      expect(settings.quote).toHaveBeenCalledWith(new Prisma.Decimal("40.00"));
      expect(data.subtotal.toFixed(2)).toBe("40.00");
      expect(data.shippingFee.toFixed(2)).toBe("250.00");
      expect(data.total.toFixed(2)).toBe("290.00");
    });

    it("refuses cash on delivery above the store's limit, before touching stock", async () => {
      cartService.getCart.mockResolvedValue(CART_WITH_ITEM);
      settings.quote.mockResolvedValue({
        shippingFee: new Prisma.Decimal(0),
        total: new Prisma.Decimal("40.00"),
        freeShippingThreshold: null,
        cashOnDeliveryLimit: new Prisma.Decimal("39.99"),
      });

      await expect(service.checkout(CUSTOMER, CHECKOUT)).rejects.toThrow(
        "Cash on delivery is available on orders up to Rs 39.99. Please remove some items.",
      );
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it("needs an email from a guest", async () => {
      cartService.getCart.mockResolvedValue(CART_WITH_ITEM);

      await expect(service.checkout({ guestToken: "guest-1" }, CHECKOUT)).rejects.toThrow(
        "Enter your email so we can send you order updates",
      );
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it("places a guest's order from their guest cart, returning an access token stored only as a hash", async () => {
      readyToCheckOut();
      prisma.tx.order.create.mockResolvedValue(
        buildOrderRow({ userId: null, email: "guest@example.com", guestAccessTokenHash: "h" }),
      );

      const result = await service.checkout(
        { guestToken: "guest-1" },
        { ...CHECKOUT, email: "guest@example.com" },
      );

      expect(cartService.getCart).toHaveBeenCalledWith({ guestToken: "guest-1" });
      const { data } = prisma.tx.order.create.mock.calls[0]![0] as {
        data: { userId?: string; email: string; guestAccessTokenHash: string };
      };
      expect(data.userId).toBeUndefined();
      expect(data.email).toBe("guest@example.com");
      expect(result.accessToken).toMatch(/^[0-9a-f]{64}$/);
      expect(data.guestAccessTokenHash).toBe(sha256(result.accessToken!));
      expect(prisma.tx.cart.deleteMany).toHaveBeenCalledWith({ where: { guestToken: "guest-1" } });
      expect(result.isGuest).toBe(true);
    });

    it("checks and decrements the variant's own inventory, not the product's, for a variant line", async () => {
      cartService.getCart.mockResolvedValue(CART_WITH_VARIANT_ITEM);
      prisma.tx.product.findUnique.mockResolvedValue(DB_PRODUCT);
      prisma.tx.productVariant.findUnique.mockResolvedValue(DB_VARIANT);
      prisma.tx.inventory.updateMany.mockResolvedValue({ count: 1 });
      prisma.tx.order.create.mockResolvedValue(
        buildOrderRow({
          items: [
            {
              productId: "prod-1",
              productName: "Classic Tee",
              productSku: "TSHIRT-001",
              variantId: "var-1",
              variantSku: "TSHIRT-001-RED-M",
              variantAttributes: { color: "Red", size: "M" },
              unitPrice: new Prisma.Decimal("22.00"),
              quantity: 2,
              lineTotal: new Prisma.Decimal("44.00"),
            },
          ],
        }),
      );

      const result = await service.checkout(CUSTOMER, CHECKOUT);

      expect(prisma.tx.inventory.updateMany).toHaveBeenCalledWith({
        where: { variantId: "var-1", version: 0 },
        data: { quantityAvailable: { decrement: 2 }, version: { increment: 1 } },
      });
      expect(prisma.tx.order.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            items: {
              create: [
                expect.objectContaining({
                  variantId: "var-1",
                  variantSku: "TSHIRT-001-RED-M",
                  variantAttributes: { color: "Red", size: "M" },
                }),
              ],
            },
          }),
        }),
      );
      expect(result.items[0]?.variantSku).toBe("TSHIRT-001-RED-M");
    });

    it("rejects when the variant's own stock, not the product's, is insufficient", async () => {
      cartService.getCart.mockResolvedValue(CART_WITH_VARIANT_ITEM);
      prisma.tx.product.findUnique.mockResolvedValue(DB_PRODUCT); // product itself has 5 available
      prisma.tx.productVariant.findUnique.mockResolvedValue({
        ...DB_VARIANT,
        inventory: { quantityAvailable: 1, version: 0 }, // variant only has 1
      });

      await expect(service.checkout(CUSTOMER, CHECKOUT)).rejects.toThrow(/Not enough stock/);
      expect(prisma.tx.order.create).not.toHaveBeenCalled();
    });
  });

  describe("findOrders", () => {
    const query = (overrides: Partial<OrderQuery> = {}): OrderQuery => ({
      page: 1,
      pageSize: 20,
      ...overrides,
    });

    it("scopes a CUSTOMER caller to their own orders and applies pagination", async () => {
      prisma.order.findMany.mockResolvedValue([buildOrderRow()]);
      prisma.order.count.mockResolvedValue(1);

      const result = await service.findOrders("user-1", false, query({ page: 2, pageSize: 5 }));

      expect(prisma.order.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { userId: "user-1" }, skip: 5, take: 5 }),
      );
      expect(prisma.order.count).toHaveBeenCalledWith({ where: { userId: "user-1" } });
      expect(result).toEqual({
        items: [expect.objectContaining({ id: "order-1" })],
        total: 1,
        page: 2,
        pageSize: 5,
      });
    });

    it("ignores a userId filter for a non-staff caller", async () => {
      prisma.order.findMany.mockResolvedValue([]);
      prisma.order.count.mockResolvedValue(0);

      await service.findOrders("user-1", false, query({ userId: "someone-else" }));

      expect(prisma.order.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { userId: "user-1" } }),
      );
    });

    it("returns every order for a staff caller with no filters", async () => {
      prisma.order.findMany.mockResolvedValue([]);
      prisma.order.count.mockResolvedValue(0);

      await service.findOrders("admin-1", true, query());

      expect(prisma.order.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: {} }));
    });

    it("scopes a staff caller to one customer and/or one status", async () => {
      prisma.order.findMany.mockResolvedValue([]);
      prisma.order.count.mockResolvedValue(0);

      await service.findOrders("admin-1", true, query({ userId: "customer-1", status: "PLACED" }));

      expect(prisma.order.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { userId: "customer-1", status: "PLACED" } }),
      );
    });

    it("lets a customer filter their own orders by status", async () => {
      prisma.order.findMany.mockResolvedValue([]);
      prisma.order.count.mockResolvedValue(0);

      await service.findOrders("user-1", false, query({ status: "DELIVERED" }));

      expect(prisma.order.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { userId: "user-1", status: "DELIVERED" } }),
      );
    });
  });

  describe("findOrder", () => {
    it("404s a customer for an order belonging to a different user", async () => {
      prisma.order.findUnique.mockResolvedValue(buildOrderRow({ userId: "someone-else" }));

      await expect(
        service.findOrder({ userId: "user-1", isStaff: false }, "order-1"),
      ).rejects.toThrow("Order not found");
    });

    it("404s when no such order exists, staff or not", async () => {
      prisma.order.findUnique.mockResolvedValue(null);

      await expect(
        service.findOrder({ userId: "user-1", isStaff: false }, "missing"),
      ).rejects.toThrow("Order not found");
      await expect(
        service.findOrder({ userId: "admin-1", isStaff: true }, "missing"),
      ).rejects.toThrow("Order not found");
    });

    it("returns the order when owned by the caller", async () => {
      prisma.order.findUnique.mockResolvedValue(buildOrderRow());

      await expect(
        service.findOrder({ userId: "user-1", isStaff: false }, "order-1"),
      ).resolves.toEqual(expect.objectContaining({ id: "order-1" }));
    });

    it("returns any order for a staff caller regardless of ownership", async () => {
      prisma.order.findUnique.mockResolvedValue(buildOrderRow({ userId: null }));

      await expect(
        service.findOrder({ userId: "admin-1", isStaff: true }, "order-1"),
      ).resolves.toEqual(expect.objectContaining({ id: "order-1", isGuest: true }));
    });

    it("returns a guest order to whoever has its token, and 404s a wrong token", async () => {
      prisma.order.findUnique.mockResolvedValue(
        buildOrderRow({ userId: null, guestAccessTokenHash: sha256("the-token") }),
      );

      await expect(service.findOrder({ token: "the-token" }, "order-1")).resolves.toEqual(
        expect.objectContaining({ id: "order-1" }),
      );
      await expect(service.findOrder({ token: "wrong" }, "order-1")).rejects.toThrow(
        "Order not found",
      );
    });

    it("never opens an account's order by token", async () => {
      prisma.order.findUnique.mockResolvedValue(buildOrderRow());

      await expect(service.findOrder({ token: "anything" }, "order-1")).rejects.toThrow(
        "Order not found",
      );
    });
  });

  describe("cancelOrder", () => {
    it("404s when the order belongs to a different user", async () => {
      prisma.order.findUnique.mockResolvedValue(buildOrderRow({ userId: "someone-else" }));

      await expect(service.cancelOrder({ userId: "user-1" }, "order-1")).rejects.toThrow(
        "Order not found",
      );
    });

    it("404s a guest with the wrong token", async () => {
      prisma.order.findUnique.mockResolvedValue(
        buildOrderRow({ userId: null, guestAccessTokenHash: sha256("the-token") }),
      );

      await expect(service.cancelOrder({ token: "wrong" }, "order-1")).rejects.toThrow(
        "Order not found",
      );
    });

    it.each(["SHIPPED", "DELIVERED", "CANCELLED", "RETURNED"])(
      "rejects cancelling a %s order",
      async (status) => {
        prisma.order.findUnique.mockResolvedValue(buildOrderRow({ status }));

        await expect(service.cancelOrder({ userId: "user-1" }, "order-1")).rejects.toThrow(
          "Only an order that hasn't shipped yet can be cancelled",
        );
        expect(prisma.$transaction).not.toHaveBeenCalled();
      },
    );

    it("rejects without restocking when a concurrent request already moved the order on", async () => {
      // Read as PLACED, but by the time the conditional update runs, another
      // request has cancelled (or confirmed) it, so the update matches no row.
      prisma.order.findUnique.mockResolvedValue(buildOrderRow());
      prisma.tx.order.update.mockRejectedValue(P2025());

      await expect(service.cancelOrder({ userId: "user-1" }, "order-1")).rejects.toThrow(
        /hasn't shipped yet/,
      );
      expect(prisma.tx.inventory.updateMany).not.toHaveBeenCalled();
    });

    it.each(["PLACED", "CONFIRMED"])("cancels a %s order and restores stock", async (status) => {
      prisma.order.findUnique.mockResolvedValue(buildOrderRow({ status }));
      prisma.tx.order.update.mockResolvedValue(buildOrderRow({ status: "CANCELLED" }));

      const result = await service.cancelOrder({ userId: "user-1" }, "order-1");

      expect(prisma.tx.inventory.updateMany).toHaveBeenCalledWith({
        where: { productId: "prod-1" },
        data: { quantityAvailable: { increment: 2 }, version: { increment: 1 } },
      });
      expect(prisma.tx.order.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "order-1", status },
          data: { status: "CANCELLED" },
        }),
      );
      expect(result.status).toBe("CANCELLED");
    });

    it("lets a guest cancel with their token", async () => {
      prisma.order.findUnique.mockResolvedValue(
        buildOrderRow({ userId: null, guestAccessTokenHash: sha256("the-token") }),
      );
      prisma.tx.order.update.mockResolvedValue(buildOrderRow({ status: "CANCELLED" }));

      await expect(service.cancelOrder({ token: "the-token" }, "order-1")).resolves.toEqual(
        expect.objectContaining({ status: "CANCELLED" }),
      );
    });

    it("restocks the variant's own inventory, not the product's, when the order item has a variant", async () => {
      prisma.order.findUnique.mockResolvedValue(
        buildOrderRow({
          items: [
            {
              productId: "prod-1",
              productName: "Classic Tee",
              productSku: "TSHIRT-001",
              variantId: "var-1",
              variantSku: "TSHIRT-001-RED-M",
              variantAttributes: { color: "Red", size: "M" },
              unitPrice: new Prisma.Decimal("22.00"),
              quantity: 2,
              lineTotal: new Prisma.Decimal("44.00"),
            },
          ],
        }),
      );
      prisma.tx.order.update.mockResolvedValue(buildOrderRow({ status: "CANCELLED" }));

      await service.cancelOrder({ userId: "user-1" }, "order-1");

      expect(prisma.tx.inventory.updateMany).toHaveBeenCalledWith({
        where: { variantId: "var-1" },
        data: { quantityAvailable: { increment: 2 }, version: { increment: 1 } },
      });
    });
  });

  describe("updateStatus", () => {
    it("404s when no such order exists", async () => {
      prisma.order.findUnique.mockResolvedValue(null);

      await expect(service.updateStatus("missing", "CONFIRMED")).rejects.toThrow("Order not found");
    });

    it.each([
      ["PLACED", "CONFIRMED"],
      ["CONFIRMED", "SHIPPED"],
    ])("moves %s to %s", async (from, to) => {
      prisma.order.findUnique.mockResolvedValue(buildOrderRow({ status: from }));
      prisma.tx.order.update.mockResolvedValue(buildOrderRow({ status: to }));

      const result = await service.updateStatus("order-1", to as "CONFIRMED");

      expect(prisma.tx.order.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "order-1", status: from },
          data: { status: to },
        }),
      );
      expect(prisma.tx.inventory.updateMany).not.toHaveBeenCalled();
      expect(result.status).toBe(to);
    });

    it("marks a cash-on-delivery order paid when it's delivered (the courier collected the cash)", async () => {
      prisma.order.findUnique.mockResolvedValue(buildOrderRow({ status: "SHIPPED" }));
      prisma.tx.order.update.mockResolvedValue(
        buildOrderRow({ status: "DELIVERED", paymentStatus: "PAID" }),
      );

      const result = await service.updateStatus("order-1", "DELIVERED");

      expect(prisma.tx.order.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "order-1", status: "SHIPPED" },
          // When it was delivered, for the review reminder a few days later.
          data: { status: "DELIVERED", paymentStatus: "PAID", deliveredAt: expect.any(Date) },
        }),
      );
      expect(result.paymentStatus).toBe("PAID");
    });

    it.each([
      ["PLACED", "CANCELLED"],
      ["CONFIRMED", "CANCELLED"],
      ["SHIPPED", "RETURNED"],
    ])("moves %s to %s and puts the stock back", async (from, to) => {
      prisma.order.findUnique.mockResolvedValue(buildOrderRow({ status: from }));
      prisma.tx.order.update.mockResolvedValue(buildOrderRow({ status: to }));

      await service.updateStatus("order-1", to as "CANCELLED");

      expect(prisma.tx.order.update).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: "order-1", status: from }, data: { status: to } }),
      );
      expect(prisma.tx.inventory.updateMany).toHaveBeenCalledWith({
        where: { productId: "prod-1" },
        data: { quantityAvailable: { increment: 2 }, version: { increment: 1 } },
      });
    });

    it("409s instead of overwriting when the order changed between read and write (e.g. a concurrent cancel)", async () => {
      // Read as PLACED, but the customer cancelled before the write, so the
      // update guarded on the status we read matches no row -- and nothing
      // is restocked twice.
      prisma.order.findUnique.mockResolvedValue(buildOrderRow({ status: "PLACED" }));
      prisma.tx.order.update.mockRejectedValue(P2025());

      const attempt = service.updateStatus("order-1", "CANCELLED");

      await expect(attempt).rejects.toBeInstanceOf(ConflictException);
      await expect(attempt).rejects.toThrow(/changed while you were updating it/);
      expect(prisma.tx.inventory.updateMany).not.toHaveBeenCalled();
    });

    it.each([
      [
        "PLACED",
        "SHIPPED",
        'Can\'t move an order from "PLACED" to "SHIPPED" -- it can go to "CONFIRMED" or "CANCELLED"',
      ],
      [
        "PLACED",
        "RETURNED",
        'Can\'t move an order from "PLACED" to "RETURNED" -- it can go to "CONFIRMED" or "CANCELLED"',
      ],
      [
        "SHIPPED",
        "CANCELLED",
        'Can\'t move an order from "SHIPPED" to "CANCELLED" -- it can go to "DELIVERED" or "RETURNED"',
      ],
      [
        "SHIPPED",
        "CONFIRMED",
        'Can\'t move an order from "SHIPPED" to "CONFIRMED" -- it can go to "DELIVERED" or "RETURNED"',
      ],
      ["DELIVERED", "RETURNED", 'The order is "DELIVERED", which has no further status to move to'],
      [
        "CANCELLED",
        "CONFIRMED",
        'The order is "CANCELLED", which has no further status to move to',
      ],
      ["RETURNED", "SHIPPED", 'The order is "RETURNED", which has no further status to move to'],
    ])("rejects %s to %s", async (from, to, message) => {
      prisma.order.findUnique.mockResolvedValue(buildOrderRow({ status: from }));

      const attempt = service.updateStatus("order-1", to as "SHIPPED");

      await expect(attempt).rejects.toBeInstanceOf(ConflictException);
      await expect(attempt).rejects.toThrow(message);
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });
  });

  describe("status emails", () => {
    function sentSubjects(): string[] {
      return email.send.mock.calls.map(([message]) => (message as { subject: string }).subject);
    }

    it("emails the customer when staff move their order on", async () => {
      prisma.order.findUnique.mockResolvedValue(buildOrderRow({ status: "CONFIRMED" }));
      prisma.tx.order.update.mockResolvedValue(buildOrderRow({ status: "SHIPPED" }));

      await service.updateStatus("order-1", "SHIPPED");

      await vi.waitFor(() => expect(email.send).toHaveBeenCalledTimes(1));
      const [message] = email.send.mock.calls[0]! as [{ to: string; subject: string }];
      expect(message.to).toBe("ayesha@example.com");
      expect(message.subject).toBe("Your order #ORDER1 is on its way");
    });

    it("words a status email the way staff set it for that status", async () => {
      wording.forKind.mockResolvedValue({
        subject: "{order} has left our shop",
        heading: "Good news, {name}",
        message: "It's with the courier.",
      });
      prisma.order.findUnique.mockResolvedValue(buildOrderRow({ status: "CONFIRMED" }));
      prisma.tx.order.update.mockResolvedValue(buildOrderRow({ status: "SHIPPED" }));

      await service.updateStatus("order-1", "SHIPPED");

      await vi.waitFor(() => expect(sentSubjects()).toEqual(["#ORDER1 has left our shop"]));
      expect(wording.forKind).toHaveBeenCalledWith("ORDER_SHIPPED");
    });

    it("confirms a customer's own cancellation by email", async () => {
      prisma.order.findUnique.mockResolvedValue(buildOrderRow());
      prisma.tx.order.update.mockResolvedValue(buildOrderRow({ status: "CANCELLED" }));

      await service.cancelOrder({ userId: "user-1" }, "order-1");

      await vi.waitFor(() =>
        expect(sentSubjects()).toEqual(["Your order #ORDER1 has been cancelled"]),
      );
    });

    it("sends nothing for a refused parcel", async () => {
      prisma.order.findUnique.mockResolvedValue(buildOrderRow({ status: "SHIPPED" }));
      prisma.tx.order.update.mockResolvedValue(buildOrderRow({ status: "RETURNED" }));

      await service.updateStatus("order-1", "RETURNED");
      await new Promise((resolve) => setTimeout(resolve, 10));

      expect(email.send).not.toHaveBeenCalled();
    });

    it("still applies the move when the email can't be sent", async () => {
      prisma.order.findUnique.mockResolvedValue(buildOrderRow({ status: "PLACED" }));
      prisma.tx.order.update.mockResolvedValue(buildOrderRow({ status: "CONFIRMED" }));
      email.send.mockRejectedValue(new Error("SMTP down"));

      await expect(service.updateStatus("order-1", "CONFIRMED")).resolves.toMatchObject({
        status: "CONFIRMED",
      });
      await vi.waitFor(() => expect(email.send).toHaveBeenCalledTimes(1));
    });

    it("sends nothing when the move loses a race and isn't applied", async () => {
      prisma.order.findUnique.mockResolvedValue(buildOrderRow({ status: "PLACED" }));
      prisma.tx.order.update.mockRejectedValue(P2025());

      await expect(service.updateStatus("order-1", "CONFIRMED")).rejects.toBeInstanceOf(
        ConflictException,
      );
      await new Promise((resolve) => setTimeout(resolve, 10));

      expect(email.send).not.toHaveBeenCalled();
    });
  });

  describe("customerHistory", () => {
    it("counts the other orders sent to the same mobile number, by outcome", async () => {
      prisma.order.findUnique.mockResolvedValue(buildOrderRow());
      prisma.order.groupBy.mockResolvedValue([
        { status: "DELIVERED", _count: { _all: 3 } },
        { status: "RETURNED", _count: { _all: 2 } },
        { status: "CANCELLED", _count: { _all: 1 } },
        { status: "PLACED", _count: { _all: 1 } },
      ]);

      const result = await service.customerHistory("order-1");

      expect(prisma.order.groupBy).toHaveBeenCalledWith({
        by: ["status"],
        where: { shippingPhone: "+923001234567", id: { not: "order-1" } },
        _count: { _all: true },
      });
      expect(result).toEqual({
        phone: "+923001234567",
        orders: 7,
        delivered: 3,
        cancelled: 1,
        returned: 2,
      });
    });

    it("has nothing to match for an old order without a phone", async () => {
      prisma.order.findUnique.mockResolvedValue(buildOrderRow({ shippingPhone: null }));

      await expect(service.customerHistory("order-1")).resolves.toEqual({
        phone: null,
        orders: 0,
        delivered: 0,
        cancelled: 0,
        returned: 0,
      });
      expect(prisma.order.groupBy).not.toHaveBeenCalled();
    });

    it("404s an unknown order", async () => {
      prisma.order.findUnique.mockResolvedValue(null);

      await expect(service.customerHistory("missing")).rejects.toThrow("Order not found");
    });
  });
  describe("trackOrder", () => {
    it("finds the order by its mobile number and the end of its id, showing nothing personal", async () => {
      prisma.order.findFirst.mockResolvedValue(
        buildOrderRow({ id: "01a1b2c3-0000-7000-8000-00001a2b3c4d" }),
      );

      const result = await service.trackOrder({ reference: "1a2b3c4d", phone: "+923001234567" });

      expect(prisma.order.findFirst).toHaveBeenCalledWith({
        where: { shippingPhone: "+923001234567", id: { endsWith: "1a2b3c4d" } },
        include: { items: true },
      });
      expect(result).toEqual({
        reference: "#1A2B3C4D",
        status: "PLACED",
        paymentMethod: "CASH_ON_DELIVERY",
        paymentStatus: "UNPAID",
        items: [{ productName: "Classic Tee", variantAttributes: null, quantity: 2 }],
        total: "40.00",
        refundedTotal: "0.00",
        currency: "PKR",
        city: "Lahore",
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
      });
    });

    it("says how much has been paid back, but not how or where to", async () => {
      prisma.order.findFirst.mockResolvedValue(
        buildOrderRow({
          id: "01a1b2c3-0000-7000-8000-00001a2b3c4d",
          status: "DELIVERED",
          refundedTotal: new Prisma.Decimal("25.50"),
        }),
      );

      const result = await service.trackOrder({ reference: "1a2b3c4d", phone: "+923001234567" });

      expect(result.refundedTotal).toBe("25.50");
      expect(result).not.toHaveProperty("refunds");
    });

    it("404s when nothing matches both", async () => {
      prisma.order.findFirst.mockResolvedValue(null);

      await expect(
        service.trackOrder({ reference: "1a2b3c4d", phone: "+923001234567" }),
      ).rejects.toThrow("We couldn't find an order with that number and mobile number.");
    });
  });
});
