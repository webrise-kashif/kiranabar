import { VersioningType, type INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import cookieParser from "cookie-parser";
import { ZodValidationPipe } from "nestjs-zod";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AppModule } from "../src/app.module";
import { HttpExceptionFilter } from "../src/common/filters/http-exception.filter";
import { ResponseEnvelopeInterceptor } from "../src/common/interceptors/response-envelope.interceptor";
import { PrismaService } from "../src/prisma/prisma.service";

// A returning customer with a clean record skips the confirmation call.
// Requires a migrated, seeded database.
describe("Confirming returning customers automatically (e2e)", () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let adminCookies: string[];
  let buyer: string[];
  let savedSettings: Record<string, unknown>;
  const RUN = Date.now();
  const slug = `auto-confirm-spec-${RUN}`;
  const buyerEmail = `auto-confirm-spec-${RUN}@example.com`;
  // A number no other run has used, so only this spec's orders count.
  const phone = `0345${String(RUN).slice(-7)}`;
  let productId: string;

  const api = () => request(app.getHttpServer());
  const cookiesOf = (res: request.Response): string[] => {
    const raw: unknown = res.headers["set-cookie"];
    return Array.isArray(raw) ? raw : typeof raw === "string" ? [raw] : [];
  };
  const setAutoConfirm = (autoConfirmTrusted: boolean) =>
    api()
      .put("/api/v1/settings/checkout")
      .set("Cookie", adminCookies)
      .send({ ...savedSettings, autoConfirmTrusted })
      .expect(200);
  /** Places an order to this spec's number; returns its id, status and mark. */
  async function order(): Promise<{ id: string; status: string; autoConfirmed: boolean }> {
    await api().post("/api/v1/cart/items").set("Cookie", buyer).send({ productId, quantity: 1 });
    const res = await api()
      .post("/api/v1/orders/checkout")
      .set("Cookie", buyer)
      .send({
        shippingAddress: {
          recipientName: "Bilal Ahmed",
          phone,
          line1: "5 Jinnah Road",
          city: "Quetta",
          state: "Balochistan",
        },
      })
      .expect(201);
    return res.body.data;
  }
  const move = (id: string, status: string) =>
    api()
      .patch(`/api/v1/orders/${id}/status`)
      .set("Cookie", adminCookies)
      .send({ status })
      .expect(200);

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

    adminCookies = cookiesOf(
      await api()
        .post("/api/v1/auth/login")
        .send({ email: "admin@example.com", password: "dev-password-123" })
        .expect(200),
    );
    savedSettings = (await api().get("/api/v1/settings/checkout").expect(200)).body.data;
    await setAutoConfirm(true);

    productId = (
      await api()
        .post("/api/v1/products")
        .set("Cookie", adminCookies)
        .send({
          name: `Auto Confirm Spec ${RUN}`,
          slug,
          sku: `AUTO-CONFIRM-SPEC-${RUN}`,
          price: "500.00",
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
    await api().put("/api/v1/settings/checkout").set("Cookie", adminCookies).send(savedSettings);
    await prisma.order.deleteMany({ where: { email: buyerEmail } });
    await prisma.user.deleteMany({ where: { email: buyerEmail } });
    await prisma.product.deleteMany({ where: { slug } });
    await app.close();
  });

  it("leaves a new number's first order for staff to confirm by phone", async () => {
    const first = await order();
    expect(first).toMatchObject({ status: "PLACED", autoConfirmed: false });

    // Staff call, then it goes out and arrives.
    for (const status of ["CONFIRMED", "SHIPPED", "DELIVERED"]) await move(first.id, status);
  });

  it("confirms the next order straight away, once the number has a clean record", async () => {
    const next = await order();

    expect(next).toMatchObject({ status: "CONFIRMED", autoConfirmed: true });
    // Staff carry on from there: it can be shipped right away.
    await move(next.id, "SHIPPED");
  });

  it("leaves it to staff when the setting is off", async () => {
    await setAutoConfirm(false);
    try {
      expect(await order()).toMatchObject({ status: "PLACED", autoConfirmed: false });
    } finally {
      await setAutoConfirm(true);
    }
  });

  it("stops trusting a number once one of its orders is cancelled", async () => {
    const placed = await prisma.order.findFirstOrThrow({
      where: { email: buyerEmail, status: "PLACED" },
    });
    await api().patch(`/api/v1/orders/${placed.id}/cancel`).set("Cookie", buyer).expect(200);

    expect(await order()).toMatchObject({ status: "PLACED", autoConfirmed: false });
  });
});
