import { VersioningType, type INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import cookieParser from "cookie-parser";
import { ZodValidationPipe } from "nestjs-zod";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { AppModule } from "../src/app.module";
import { HttpExceptionFilter } from "../src/common/filters/http-exception.filter";
import { ResponseEnvelopeInterceptor } from "../src/common/interceptors/response-envelope.interceptor";
import { EmailService, type EmailMessage } from "../src/email/email.service";
import { PrismaService } from "../src/prisma/prisma.service";
import { withoutAutoConfirm } from "./support/auto-confirm";

// Staff are warned about stock at or below the level in the settings.
// Requires a migrated, seeded database.
describe("Low-stock warnings (e2e)", () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let restoreAutoConfirm: () => Promise<void>;
  let adminCookies: string[];
  const RUN = Date.now();
  const slugs = {
    low: `low-stock-spec-low-${RUN}`,
    plenty: `low-stock-spec-plenty-${RUN}`,
    crossing: `low-stock-spec-crossing-${RUN}`,
  };
  const buyerEmail = `low-stock-spec-${RUN}@example.com`;
  const ids: Record<keyof typeof slugs, string> = { low: "", plenty: "", crossing: "" };

  const api = () => request(app.getHttpServer());
  const cookiesOf = (res: request.Response): string[] => {
    const raw: unknown = res.headers["set-cookie"];
    return Array.isArray(raw) ? raw : typeof raw === "string" ? [raw] : [];
  };
  const product = async (key: keyof typeof slugs, initialQuantity: number) => {
    ids[key] = (
      await api()
        .post("/api/v1/products")
        .set("Cookie", adminCookies)
        .send({
          name: `Low Stock Spec ${key} ${RUN}`,
          slug: slugs[key],
          sku: `LOW-STOCK-SPEC-${key.toUpperCase()}-${RUN}`,
          price: "100.00",
          status: "ACTIVE",
          initialQuantity,
        })
        .expect(201)
    ).body.data.id as string;
  };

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
    // The level is 5 unless a spec changed it; this spec relies on it.
    await prisma.checkoutSettings.update({ where: { id: 1 }, data: { lowStockThreshold: 5 } });
    await product("low", 2);
    await product("plenty", 50);
    await product("crossing", 6);
  });

  afterAll(async () => {
    await prisma.order.deleteMany({ where: { email: buyerEmail } });
    await prisma.user.deleteMany({ where: { email: buyerEmail } });
    await prisma.product.deleteMany({ where: { slug: { in: Object.values(slugs) } } });
    // Its warning is logged, about no one order, so the clean-up keeps it.
    await prisma.emailLog.deleteMany({
      where: { kind: "LOW_STOCK", subject: { contains: `Low Stock Spec crossing ${RUN}` } },
    });
    await restoreAutoConfirm();
    await app.close();
  });

  it("narrows the staff's product list to what's running low, with each one's stock", async () => {
    const res = await api()
      .get("/api/v1/products?stock=low&pageSize=100")
      .set("Cookie", adminCookies)
      .expect(200);
    const found = res.body.data.items as { id: string; stock: unknown }[];

    expect(found.find((item) => item.id === ids.low)?.stock).toEqual({
      available: 2,
      level: "LOW",
    });
    expect(found.some((item) => item.id === ids.plenty)).toBe(false);
  });

  it("shows staff the stock of every product in the list", async () => {
    const res = await api()
      .get(`/api/v1/products?search=${encodeURIComponent(`Low Stock Spec plenty ${RUN}`)}`)
      .set("Cookie", adminCookies)
      .expect(200);

    expect(res.body.data.items[0].stock).toEqual({ available: 50, level: "OK" });
  });

  it("never shows shoppers the stock summary, nor filters for them", async () => {
    const res = await api().get("/api/v1/products?stock=low&pageSize=100").expect(200);
    const items = res.body.data.items as Record<string, unknown>[];

    expect(items.every((item) => !("stock" in item))).toBe(true);
    // Not narrowed: plentiful products are still listed for shoppers.
    expect(items.some((item) => item.id === ids.plenty)).toBe(true);
  });

  it("emails the staff when an order takes an item down to the level", async () => {
    const buyer = cookiesOf(
      await api()
        .post("/api/v1/auth/register")
        .send({ email: buyerEmail, password: "correct horse battery" })
        .expect(201),
    );
    await api()
      .post("/api/v1/cart/items")
      .set("Cookie", buyer)
      .send({ productId: ids.crossing, quantity: 2 })
      .expect(201);

    const send = vi.spyOn(app.get(EmailService), "send");
    try {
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

      await vi.waitFor(() => {
        const subjects = send.mock.calls.map(([email]) => (email as EmailMessage).subject);
        expect(subjects).toContain(`Running low: Low Stock Spec crossing ${RUN} — 4 left`);
      });
    } finally {
      send.mockRestore();
    }
  });
});
