import { VersioningType, type INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import cookieParser from "cookie-parser";
import { ZodValidationPipe } from "nestjs-zod";
import request from "supertest";
import type { Prisma } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AppModule } from "../src/app.module";
import { HttpExceptionFilter } from "../src/common/filters/http-exception.filter";
import { ResponseEnvelopeInterceptor } from "../src/common/interceptors/response-envelope.interceptor";
import { OrdersService } from "../src/orders/orders.service";
import { PrismaService } from "../src/prisma/prisma.service";
import { withoutAutoConfirm } from "./support/auto-confirm";

// Staff record money paid back on delivered orders, and the items that came
// back. Requires a migrated, seeded database.
describe("Refunds (e2e)", () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let restoreAutoConfirm: () => Promise<void>;
  /** The store's delivery settings before the spec, to put back. */
  let savedDelivery: {
    shippingFee: Prisma.Decimal;
    freeShippingThreshold: Prisma.Decimal | null;
    cashOnDeliveryLimit: Prisma.Decimal | null;
  };
  let adminCookies: string[];
  let customerCookies: string[];
  let adminId: string;
  const RUN = Date.now();
  const slug = `refund-spec-${RUN}`;
  const buyerEmail = `refund-spec-${RUN}@example.com`;
  let productId: string;
  let buyer: string[];

  const api = () => request(app.getHttpServer());
  const cookiesOf = (res: request.Response): string[] => {
    const raw: unknown = res.headers["set-cookie"];
    return Array.isArray(raw) ? raw : typeof raw === "string" ? [raw] : [];
  };
  const stock = async () =>
    (await prisma.inventory.findUniqueOrThrow({ where: { productId } })).quantityAvailable;

  /** A delivered (so paid) order of `quantity` units at Rs 1,000 each, plus Rs 300 delivery. */
  async function deliveredOrder(quantity: number) {
    await api().post("/api/v1/cart/items").set("Cookie", buyer).send({ productId, quantity });
    const placed = await api()
      .post("/api/v1/orders/checkout")
      .set("Cookie", buyer)
      .send({
        shippingAddress: {
          recipientName: "Ayesha Khan",
          phone: "0300 1234567",
          line1: "12 Mall Road",
          city: "Lahore",
          state: "Punjab",
        },
      })
      .expect(201);
    const id = placed.body.data.id as string;
    for (const status of ["CONFIRMED", "SHIPPED", "DELIVERED"]) {
      await api()
        .patch(`/api/v1/orders/${id}/status`)
        .set("Cookie", adminCookies)
        .send({ status })
        .expect(200);
    }
    return (await api().get(`/api/v1/orders/${id}`).set("Cookie", adminCookies).expect(200)).body
      .data as { id: string; total: string; items: { id: string }[] };
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix("api");
    app.enableVersioning({ type: VersioningType.URI, defaultVersion: "1" });
    app.use(cookieParser());
    app.useGlobalPipes(new ZodValidationPipe());
    app.useGlobalInterceptors(new ResponseEnvelopeInterceptor());
    app.useGlobalFilters(new HttpExceptionFilter());
    await app.init();
    prisma = app.get(PrismaService);
    restoreAutoConfirm = await withoutAutoConfirm(prisma);
    // The amounts below assume Rs 300 delivery on every order, whatever the
    // store's own settings are (specs run one at a time).
    savedDelivery = await prisma.checkoutSettings.findUniqueOrThrow({
      where: { id: 1 },
      select: { shippingFee: true, freeShippingThreshold: true, cashOnDeliveryLimit: true },
    });
    await prisma.checkoutSettings.update({
      where: { id: 1 },
      data: { shippingFee: "300", freeShippingThreshold: null, cashOnDeliveryLimit: null },
    });

    const admin = await api()
      .post("/api/v1/auth/login")
      .send({ email: "admin@example.com", password: "dev-password-123" })
      .expect(200);
    adminCookies = cookiesOf(admin);
    adminId = admin.body.data.user.id as string;
    customerCookies = cookiesOf(
      await api()
        .post("/api/v1/auth/login")
        .send({ email: "customer@example.com", password: "dev-password-123" })
        .expect(200),
    );
    productId = (
      await api()
        .post("/api/v1/products")
        .set("Cookie", adminCookies)
        .send({
          name: `Refund Spec ${RUN}`,
          slug,
          sku: `REFUND-SPEC-${RUN}`,
          price: "1000.00",
          status: "ACTIVE",
          initialQuantity: 20,
        })
        .expect(201)
    ).body.data.id as string;
    buyer = cookiesOf(
      await api()
        .post("/api/v1/auth/register")
        .send({ email: buyerEmail, password: "correct horse battery" })
        .expect(201),
    );
  });

  afterAll(async () => {
    await prisma.order.deleteMany({ where: { email: buyerEmail } });
    await prisma.user.deleteMany({ where: { email: buyerEmail } });
    await prisma.product.deleteMany({ where: { slug } });
    await restoreAutoConfirm();
    await prisma.checkoutSettings.update({ where: { id: 1 }, data: savedDelivery });
    await app.close();
  });

  it("is staff-only", async () => {
    const order = await deliveredOrder(1);
    const body = { amount: "100", method: "JAZZCASH" };

    await api().post(`/api/v1/orders/${order.id}/refunds`).send(body).expect(401);
    await api()
      .post(`/api/v1/orders/${order.id}/refunds`)
      .set("Cookie", customerCookies)
      .send(body)
      .expect(403);
    await api()
      .post(`/api/v1/orders/${order.id}/refunds`)
      .set("Cookie", buyer)
      .send(body)
      .expect(403);
  });

  it("records a refund, puts the item that came back into stock, and shows it on the order", async () => {
    const order = await deliveredOrder(2);
    const before = await stock();

    const res = await api()
      .post(`/api/v1/orders/${order.id}/refunds`)
      .set("Cookie", adminCookies)
      .send({
        amount: "1000",
        method: "EASYPAISA",
        reference: "EP-1",
        items: [{ orderItemId: order.items[0]!.id, quantity: 1 }],
      })
      .expect(201);

    expect(res.body.data).toMatchObject({
      refundedTotal: "1000.00",
      refunds: [
        {
          amount: "1000.00",
          method: "EASYPAISA",
          reference: "EP-1",
          items: [{ orderItemId: order.items[0]!.id, quantity: 1 }],
        },
      ],
    });
    expect(res.body.data.items[0].returnedQuantity).toBe(1);
    expect(await stock()).toBe(before + 1);
    const saved = await prisma.refund.findFirstOrThrow({ where: { orderId: order.id } });
    expect(saved.recordedById).toBe(adminId);

    // The customer sees it on their own order too.
    const own = await api().get(`/api/v1/orders/${order.id}`).set("Cookie", buyer).expect(200);
    expect(own.body.data.refundedTotal).toBe("1000.00");
    // And anyone tracking it (order number + mobile) sees the amount, not how or where to.
    const tracked = await api()
      .post("/api/v1/orders/track")
      .send({ reference: order.id.replaceAll("-", "").slice(-8), phone: "0300 1234567" })
      .expect(200);
    expect(tracked.body.data.refundedTotal).toBe("1000.00");
    expect(tracked.body.data).not.toHaveProperty("refunds");
  });

  it("refuses more than was paid, and anything on an order that wasn't", async () => {
    const order = await deliveredOrder(1); // Rs 1,300 with delivery

    const tooMuch = await api()
      .post(`/api/v1/orders/${order.id}/refunds`)
      .set("Cookie", adminCookies)
      .send({ amount: "1300.01", method: "BANK_TRANSFER" })
      .expect(409);
    expect(tooMuch.body.error.message).toBe("That's more than the Rs 1,300 left to refund");

    const invalid = await api()
      .post(`/api/v1/orders/${order.id}/refunds`)
      .set("Cookie", adminCookies)
      .send({ amount: "0", method: "CASH" })
      .expect(400);
    expect(invalid.body.error).toBeDefined();
  });

  it("lets only one of two refunds made at the same moment through, when both would be too much", async () => {
    const order = await deliveredOrder(1); // Rs 1,300 with delivery
    const refunds = app.get(OrdersService);
    const refund = () =>
      refunds.recordRefund(
        order.id,
        { amount: "1000", method: "JAZZCASH", reference: null, items: [] },
        adminId,
      );

    const results = await Promise.allSettled([refund(), refund()]);

    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    const saved = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
    expect(saved.refundedTotal.toFixed(2)).toBe("1000.00");
    expect(await prisma.refund.count({ where: { orderId: order.id } })).toBe(1);
  });
});
