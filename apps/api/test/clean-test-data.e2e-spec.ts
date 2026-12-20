import "dotenv/config";
import { Prisma } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { AppConfigService } from "../src/config/app-config.service";
import { cleanTestData } from "../src/dev/clean-test-data";
import { PrismaService } from "../src/prisma/prisma.service";

// The cleanup behind `pnpm --filter @kiranabar/api db:clean-test-data`: it
// must remove only what the browser tests and previews make, never real data.
describe("cleanTestData (e2e)", () => {
  const prisma = new PrismaService({ databaseUrl: process.env.DATABASE_URL! } as AppConfigService);
  const RUN = Date.now();
  let realProductId: string;
  let testProductId: string;
  let mixedOrderId: string;
  let realOrderId: string;
  let testOnlyOrderId: string;
  let liveTestProductId: string;
  let liveTestOrderId: string;

  function order(items: { productId: string; name: string }[], userId?: string) {
    return prisma.order.create({
      data: {
        userId,
        email: `clean-spec-${RUN}@example.com`,
        subtotal: 100,
        total: 100,
        currency: "PKR",
        shippingRecipientName: "Clean Spec",
        shippingLine1: "1 Test Road",
        shippingCity: "Lahore",
        shippingState: "Punjab",
        shippingCountry: "PK",
        items: {
          create: items.map((item) => ({
            productId: item.productId,
            productName: item.name,
            productSku: item.name,
            unitPrice: new Prisma.Decimal(100),
            quantity: 1,
            lineTotal: new Prisma.Decimal(100),
          })),
        },
      },
    });
  }

  function product(slug: string, status: "ACTIVE" | "ARCHIVED") {
    return prisma.product.create({
      data: { name: slug, slug, sku: slug.toUpperCase(), price: 100, currency: "PKR", status },
    });
  }

  beforeAll(async () => {
    realProductId = (await product(`clean-spec-real-${RUN}`, "ACTIVE")).id;
    testProductId = (await product(`smoke-clean-spec-${RUN}`, "ARCHIVED")).id;
    const testUser = await prisma.user.create({
      data: { email: `smoke-clean-spec-${RUN}@example.com`, passwordHash: "x" },
    });

    testOnlyOrderId = (await order([{ productId: testProductId, name: "test" }], testUser.id)).id;
    mixedOrderId = (
      await order([
        { productId: testProductId, name: "test" },
        { productId: realProductId, name: "real" },
      ])
    ).id;
    realOrderId = (await order([{ productId: realProductId, name: "real" }])).id;
    // A test still running: its product is on sale until the test archives it.
    liveTestProductId = (await product(`smoke-clean-spec-live-${RUN}`, "ACTIVE")).id;
    liveTestOrderId = (await order([{ productId: liveTestProductId, name: "live" }])).id;
  });

  afterAll(async () => {
    await prisma.order.deleteMany({ where: { email: `clean-spec-${RUN}@example.com` } });
    await prisma.product.deleteMany({ where: { slug: { contains: `clean-spec` } } });
    await prisma.user.deleteMany({ where: { email: `smoke-clean-spec-${RUN}@example.com` } });
    await prisma.$disconnect();
  });

  it("removes test orders and shoppers, but never touches real data -- or an order with a real product in it", async () => {
    const removed = await cleanTestData(prisma);

    expect(removed.orders).toBeGreaterThanOrEqual(1);
    expect(await prisma.order.findUnique({ where: { id: testOnlyOrderId } })).toBeNull();
    expect(
      await prisma.user.findUnique({ where: { email: `smoke-clean-spec-${RUN}@example.com` } }),
    ).toBeNull();
    // Kept: the real order, the mixed one, the real product -- and the test
    // product too, since the mixed order still needs it.
    expect(await prisma.order.findUnique({ where: { id: realOrderId } })).not.toBeNull();
    expect(await prisma.order.findUnique({ where: { id: mixedOrderId } })).not.toBeNull();
    expect(await prisma.product.findUnique({ where: { id: realProductId } })).not.toBeNull();
    expect(await prisma.product.findUnique({ where: { id: testProductId } })).not.toBeNull();
  });

  it("leaves a test still in progress alone: its product isn't archived yet", async () => {
    await cleanTestData(prisma);

    expect(await prisma.product.findUnique({ where: { id: liveTestProductId } })).not.toBeNull();
    expect(await prisma.order.findUnique({ where: { id: liveTestOrderId } })).not.toBeNull();
  });

  it("removes a test product once nothing real refers to it", async () => {
    await prisma.order.delete({ where: { id: mixedOrderId } });

    const removed = await cleanTestData(prisma);

    expect(removed.products).toBeGreaterThanOrEqual(1);
    expect(await prisma.product.findUnique({ where: { id: testProductId } })).toBeNull();
    expect(await prisma.product.findUnique({ where: { id: realProductId } })).not.toBeNull();
  });

  it("removes the email log of the test orders it removes, and of emails to test shoppers", async () => {
    // Its own finished test product and order, so earlier tests don't matter.
    const mailProduct = await product(`smoke-clean-spec-mail-${RUN}`, "ARCHIVED");
    const mailOrder = await order([{ productId: mailProduct.id, name: "test" }]);
    const email = (to: string, orderId: string | null) =>
      prisma.emailLog.create({
        data: { to, subject: "Spec", status: "SENT", html: "", text: "", orderId },
      });
    const ofTestOrder = await email(`clean-spec-${RUN}@example.com`, mailOrder.id);
    const toTestShopper = await email(`smoke-clean-spec-mail-${RUN}@example.com`, null);
    const real = await email(`real-clean-spec-${RUN}@example.com`, null);

    const removed = await cleanTestData(prisma);

    expect(removed.emails).toBeGreaterThanOrEqual(2);
    expect(await prisma.emailLog.findUnique({ where: { id: ofTestOrder.id } })).toBeNull();
    expect(await prisma.emailLog.findUnique({ where: { id: toTestShopper.id } })).toBeNull();
    expect(await prisma.emailLog.findUnique({ where: { id: real.id } })).not.toBeNull();
    await prisma.emailLog.delete({ where: { id: real.id } });
  });

  it("removes order emails whose order is gone (only tests delete orders), keeping the rest", async () => {
    const orphan = await prisma.emailLog.create({
      data: {
        to: `someone-${RUN}@example.com`,
        subject: "Spec orphan",
        kind: "ORDER_PLACED",
        status: "SENT",
        html: "",
        text: "",
        orderId: null,
      },
    });
    // Never about one order: kept.
    const lowStock = await prisma.emailLog.create({
      data: {
        to: `staff-${RUN}@example.com`,
        subject: "Spec low stock",
        kind: "LOW_STOCK",
        status: "SENT",
        html: "",
        text: "",
      },
    });

    await cleanTestData(prisma);

    expect(await prisma.emailLog.findUnique({ where: { id: orphan.id } })).toBeNull();
    expect(await prisma.emailLog.findUnique({ where: { id: lowStock.id } })).not.toBeNull();
    await prisma.emailLog.delete({ where: { id: lowStock.id } });
  });
});
