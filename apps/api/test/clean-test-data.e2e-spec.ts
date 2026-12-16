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

  beforeAll(async () => {
    const product = (slug: string, status: "ACTIVE" | "ARCHIVED") =>
      prisma.product.create({
        data: { name: slug, slug, sku: slug.toUpperCase(), price: 100, currency: "PKR", status },
      });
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
});
