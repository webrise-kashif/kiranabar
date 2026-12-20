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

// Staff find customer accounts by email or by a number they ordered with.
// Requires a migrated, seeded database.
describe("Searching customer accounts (e2e)", () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let restoreAutoConfirm: () => Promise<void>;
  let adminCookies: string[];
  let customerCookies: string[];
  const RUN = Date.now();
  const email = `users-search-spec-${RUN}@example.com`;
  const slug = `users-search-spec-${RUN}`;
  // A number no other run has used, written the local way.
  const localPhone = `0346${String(RUN).slice(-7)}`;

  const api = () => request(app.getHttpServer());
  const cookiesOf = (res: request.Response): string[] => {
    const raw: unknown = res.headers["set-cookie"];
    return Array.isArray(raw) ? raw : typeof raw === "string" ? [raw] : [];
  };
  const emailsFound = async (query: string) =>
    (
      (await api().get(`/api/v1/users?${query}`).set("Cookie", adminCookies).expect(200)).body.data
        .items as { email: string }[]
    ).map((user) => user.email);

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
    const productId = (
      await api()
        .post("/api/v1/products")
        .set("Cookie", adminCookies)
        .send({
          name: `Users Search Spec ${RUN}`,
          slug,
          sku: `USERS-SEARCH-SPEC-${RUN}`,
          price: "100.00",
          status: "ACTIVE",
          initialQuantity: 5,
        })
        .expect(201)
    ).body.data.id as string;
    const buyer = cookiesOf(
      await api()
        .post("/api/v1/auth/register")
        .send({ email, password: "correct horse battery" })
        .expect(201),
    );
    await api().post("/api/v1/cart/items").set("Cookie", buyer).send({ productId, quantity: 1 });
    await api()
      .post("/api/v1/orders/checkout")
      .set("Cookie", buyer)
      .send({
        shippingAddress: {
          recipientName: "Bilal Ahmed",
          phone: localPhone,
          line1: "5 Jinnah Road",
          city: "Quetta",
          state: "Balochistan",
        },
      })
      .expect(201);
  });

  afterAll(async () => {
    await prisma.order.deleteMany({ where: { email } });
    await prisma.user.deleteMany({ where: { email } });
    await prisma.product.deleteMany({ where: { slug } });
    await restoreAutoConfirm();
    await app.close();
  });

  it("is staff-only", async () => {
    await api().get("/api/v1/users?search=x").expect(401);
    await api().get("/api/v1/users?search=x").set("Cookie", customerCookies).expect(403);
  });

  it("finds an account by part of its email, whatever the capitals", async () => {
    expect(await emailsFound(`search=USERS-SEARCH-SPEC-${RUN}`)).toEqual([email]);
  });

  it("finds an account by a mobile number it ordered with, however it's written", async () => {
    const international = `+92 ${localPhone.slice(1, 4)} ${localPhone.slice(4)}`;

    expect(await emailsFound(`search=${encodeURIComponent(localPhone)}`)).toEqual([email]);
    expect(await emailsFound(`search=${encodeURIComponent(international)}`)).toEqual([email]);
  });

  it("narrows to a role", async () => {
    const admins = await emailsFound("role=ADMIN&pageSize=100");

    expect(admins).toContain("admin@example.com");
    expect(admins).not.toContain("customer@example.com");
  });
});
