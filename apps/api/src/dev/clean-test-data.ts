import type { Prisma } from "@prisma/client";
import type { PrismaService } from "../prisma/prisma.service";

/**
 * What the store's browser tests (apps/store/e2e) and local previews create:
 * products whose slug starts "smoke-", "preview-" or "review-preview-", and
 * shoppers at smoke-…/preview-…@example.com. Nothing real is named that way.
 * Only ARCHIVED products count: a test archives its product when it's done,
 * so one still on sale may belong to a test that's running right now.
 */
const TEST_PRODUCT: Prisma.ProductWhereInput = {
  status: "ARCHIVED",
  OR: [
    { slug: { startsWith: "smoke-" } },
    { slug: { startsWith: "preview-" } },
    { slug: { startsWith: "review-preview-" } },
  ],
};
/** The emails that are always about one order (low-stock warnings aren't). */
const ORDER_EMAIL_KINDS = [
  "ORDER_PLACED",
  "ORDER_CONFIRMED",
  "ORDER_SHIPPED",
  "ORDER_DELIVERED",
  "ORDER_CANCELLED",
  "REVIEW_REMINDER",
  "REFUND_SENT",
  "NEW_ORDER_TO_STORE",
];

const TEST_USER: Prisma.UserWhereInput = {
  AND: [
    { OR: [{ email: { startsWith: "smoke-" } }, { email: { startsWith: "preview-" } }] },
    { email: { endsWith: "@example.com" } },
  ],
};

/**
 * Removes local test data that can't clean itself up: a product with orders
 * can only be archived, never deleted, so every test that places an order
 * leaves its product behind. Development only (scripts/clean-test-data.ts
 * refuses production).
 *
 * Deliberately conservative, in one transaction: an order goes only if
 * every line in it is a finished (archived) test product; a test product only once no order
 * line refers to it; a test shopper only once they have no orders. Their
 * carts, wishlists and reviews go with them (cascades). The email log of
 * the test orders it removes goes too, of emails to test shoppers, and of
 * order emails whose order is already gone (removed by an e2e spec).
 */
export async function cleanTestData(
  prisma: PrismaService,
): Promise<{ orders: number; products: number; users: number; emails: number }> {
  return prisma.$transaction(async (tx) => {
    // Before the orders: once an order goes, its log entries lose the link.
    const emails = await tx.emailLog.deleteMany({
      where: {
        OR: [
          { order: { items: { some: {}, every: { product: TEST_PRODUCT } } } },
          {
            AND: [
              { OR: [{ to: { startsWith: "smoke-" } }, { to: { startsWith: "preview-" } }] },
              { to: { endsWith: "@example.com" } },
            ],
          },
          // An order email always has its order when it's logged, so one
          // without is a test's: in development only tests delete orders.
          { orderId: null, kind: { in: ORDER_EMAIL_KINDS } },
        ],
      },
    });
    const orders = await tx.order.deleteMany({
      where: { items: { some: {}, every: { product: TEST_PRODUCT } } },
    });
    const products = await tx.product.deleteMany({
      where: { AND: [TEST_PRODUCT, { orderItems: { none: {} } }] },
    });
    const users = await tx.user.deleteMany({
      where: { AND: [TEST_USER, { orders: { none: {} } }] },
    });
    return {
      orders: orders.count,
      products: products.count,
      users: users.count,
      emails: emails.count,
    };
  });
}
