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
import { withoutAutoConfirm } from "./support/auto-confirm";

// The staff dashboard's summary of what needs attention. Requires a
// migrated, seeded database.
describe("Dashboard (e2e)", () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let restoreAutoConfirm: () => Promise<void>;
  let adminCookies: string[];
  let customerCookies: string[];
  const RUN = Date.now();
  const slug = `dashboard-spec-${RUN}`;
  const name = `Dashboard Spec ${RUN}`;
  const buyerEmail = `dashboard-spec-${RUN}@example.com`;
  let productId: string;

  const api = () => request(app.getHttpServer());
  const cookiesOf = (res: request.Response): string[] => {
    const raw: unknown = res.headers["set-cookie"];
    return Array.isArray(raw) ? raw : typeof raw === "string" ? [raw] : [];
  };
  const summary = async () =>
    (await api().get("/api/v1/dashboard").set("Cookie", adminCookies).expect(200)).body.data;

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

    adminCookies = cookiesOf(
      await api()
        .post("/api/v1/auth/login")
        .send({ email: "admin@example.com", password: "dev-password-123" })
        .expect(200),
    );
    customerCookies = cookiesOf(
      await api()
        .post("/api/v1/auth/login")
        .send({ email: "customer@example.com", password: "dev-password-123" })
        .expect(200),
    );
    // Two in stock: running low (and still low after one is ordered).
    productId = (
      await api()
        .post("/api/v1/products")
        .set("Cookie", adminCookies)
        .send({
          name,
          slug,
          sku: `DASHBOARD-SPEC-${RUN}`,
          price: "100.00",
          status: "ACTIVE",
          initialQuantity: 2,
        })
        .expect(201)
    ).body.data.id as string;
  });

  afterAll(async () => {
    await prisma.order.deleteMany({ where: { email: buyerEmail } });
    await prisma.user.deleteMany({ where: { email: buyerEmail } });
    await prisma.product.deleteMany({ where: { slug } });
    await restoreAutoConfirm();
    await app.close();
  });

  it("is staff-only", async () => {
    const signedOut = await api().get("/api/v1/dashboard").expect(401);
    expect(signedOut.body.error).toBeDefined();
    await api().get("/api/v1/dashboard").set("Cookie", customerCookies).expect(403);
  });

  it("sums up orders waiting, what's running low, and this week's reviews", async () => {
    const data = await summary();

    expect(data).toMatchObject({
      orders: {
        toConfirm: expect.any(Number),
        toShip: expect.any(Number),
        outForDelivery: expect.any(Number),
      },
      lowStock: { threshold: 5, count: expect.any(Number) },
      reviews: { lastSevenDays: expect.any(Number) },
    });
    expect(data.lowStock.count).toBeGreaterThanOrEqual(1);
  });

  it("counts a new order as waiting to be confirmed", async () => {
    const before = (await summary()).orders.toConfirm as number;

    const buyer = cookiesOf(
      await api()
        .post("/api/v1/auth/register")
        .send({ email: buyerEmail, password: "correct horse battery" })
        .expect(201),
    );
    await api().post("/api/v1/cart/items").set("Cookie", buyer).send({ productId, quantity: 1 });
    await api()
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

    const after = await summary();
    expect(after.orders.toConfirm).toBe(before + 1);
    // One left of the two: listed among the lowest.
    expect(after.lowStock.items).toContainEqual(
      expect.objectContaining({ productId, productName: name, quantityAvailable: 1 }),
    );
  });
});
