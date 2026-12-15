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

// Requires a reachable PostgreSQL with all migrations applied and the dev
// seed run (admin@example.com, password "dev-password-123").
describe("Wishlist (e2e)", () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let adminCookies: string[];

  const RUN_ID = Date.now();
  // For cleanup: only guest wishlists this run created (suites share one DB).
  const startedAt = new Date();
  const activeSlug = `wishlist-spec-${RUN_ID}`;
  const draftSlug = `wishlist-spec-draft-${RUN_ID}`;
  const shopperEmail = `wishlist-spec-${RUN_ID}@example.com`;
  let productId: string;
  let draftProductId: string;

  function extractCookies(res: request.Response): string[] {
    const raw: unknown = res.headers["set-cookie"];
    return Array.isArray(raw) ? raw : typeof raw === "string" ? [raw] : [];
  }

  /** Just the name=value part of each Set-Cookie, as a browser would send it back. */
  function sendable(cookies: string[]): string[] {
    return cookies.map((cookie) => cookie.split(";")[0]!);
  }

  async function createProduct(slug: string, status: "ACTIVE" | "DRAFT"): Promise<string> {
    const res = await request(app.getHttpServer())
      .post("/api/v1/products")
      .set("Cookie", adminCookies)
      .send({
        name: `Wishlist Spec ${status}`,
        slug,
        sku: slug.toUpperCase(),
        price: "1500",
        status,
      })
      .expect(201);
    return res.body.data.id as string;
  }

  const productIds = (res: request.Response) =>
    (res.body.data.items as { product: { id: string } }[]).map((item) => item.product.id);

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

    const adminLogin = await request(app.getHttpServer())
      .post("/api/v1/auth/login")
      .send({ email: "admin@example.com", password: "dev-password-123" })
      .expect(200);
    adminCookies = extractCookies(adminLogin);

    productId = await createProduct(activeSlug, "ACTIVE");
    draftProductId = await createProduct(draftSlug, "DRAFT");
  });

  afterAll(async () => {
    await prisma.wishlist.deleteMany({ where: { userId: null, createdAt: { gte: startedAt } } });
    await prisma.cart.deleteMany({ where: { userId: null, createdAt: { gte: startedAt } } });
    // A user's wishlist goes with the user.
    await prisma.user.deleteMany({ where: { email: shopperEmail } });
    await prisma.product.deleteMany({ where: { slug: { in: [activeSlug, draftSlug] } } });
    await app.close();
  });

  describe("guest wishlist", () => {
    let guestCookies: string[];

    it("is empty, and sets no cookie, before anything is saved", async () => {
      const res = await request(app.getHttpServer()).get("/api/v1/wishlist").expect(200);

      expect(res.body.data).toEqual({ items: [] });
      expect(extractCookies(res)).toHaveLength(0);
    });

    it("saves a product for a guest, issuing the guest cookie", async () => {
      const res = await request(app.getHttpServer())
        .post("/api/v1/wishlist/items")
        .send({ productId })
        .expect(201);

      guestCookies = sendable(extractCookies(res));
      expect(guestCookies.some((cookie) => cookie.startsWith("guest_cart_token="))).toBe(true);
      expect(productIds(res)).toEqual([productId]);
      expect(res.body.data.items[0]).toMatchObject({
        product: { slug: activeSlug, price: "1500.00" },
        addedAt: expect.any(String),
      });
    });

    it("keeps it for that guest, and saving it again changes nothing", async () => {
      await request(app.getHttpServer())
        .post("/api/v1/wishlist/items")
        .set("Cookie", guestCookies)
        .send({ productId })
        .expect(201);

      const res = await request(app.getHttpServer())
        .get("/api/v1/wishlist")
        .set("Cookie", guestCookies)
        .expect(200);
      expect(productIds(res)).toEqual([productId]);
    });

    it("isn't visible to a different guest", async () => {
      const res = await request(app.getHttpServer()).get("/api/v1/wishlist").expect(200);

      expect(res.body.data.items).toEqual([]);
    });

    it("removes a saved product", async () => {
      const res = await request(app.getHttpServer())
        .delete(`/api/v1/wishlist/items/${productId}`)
        .set("Cookie", guestCookies)
        .expect(200);

      expect(res.body.data.items).toEqual([]);
    });

    it("gives a mobile guest the token in the body, not a cookie", async () => {
      const res = await request(app.getHttpServer())
        .post("/api/v1/wishlist/items")
        .set("X-Client-Platform", "mobile")
        .send({ productId })
        .expect(201);

      expect(extractCookies(res)).toHaveLength(0);
      const token = res.body.data.guestCartToken as string;
      expect(token).toMatch(/^[0-9a-f]{32}$/);

      const again = await request(app.getHttpServer())
        .get("/api/v1/wishlist")
        .set("X-Client-Platform", "mobile")
        .set("X-Guest-Cart-Token", token)
        .expect(200);
      expect(productIds(again)).toEqual([productId]);
    });
  });

  it("404s for a product shoppers can't see (unknown or not ACTIVE)", async () => {
    for (const id of [draftProductId, "01a2790f-0000-7000-8000-000000000000"]) {
      await request(app.getHttpServer())
        .post("/api/v1/wishlist/items")
        .send({ productId: id })
        .expect(404);
    }
  });

  it("rejects a malformed product id", async () => {
    await request(app.getHttpServer())
      .post("/api/v1/wishlist/items")
      .send({ productId: "classic-tee" })
      .expect(400);
  });

  it("moves a guest's saved products into the account on sign-up", async () => {
    const saved = await request(app.getHttpServer())
      .post("/api/v1/wishlist/items")
      .send({ productId })
      .expect(201);
    const guestCookies = sendable(extractCookies(saved));

    const registered = await request(app.getHttpServer())
      .post("/api/v1/auth/register")
      .set("Cookie", guestCookies)
      .send({ email: shopperEmail, password: "dev-password-123" })
      .expect(201);
    const userCookies = sendable(extractCookies(registered)).filter(
      (cookie) => !cookie.startsWith("guest_cart_token="),
    );

    const res = await request(app.getHttpServer())
      .get("/api/v1/wishlist")
      .set("Cookie", userCookies)
      .expect(200);
    expect(productIds(res)).toEqual([productId]);
  });
});
