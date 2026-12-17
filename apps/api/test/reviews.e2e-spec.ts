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

// Requires a reachable PostgreSQL with all migrations applied and the dev
// seed run (admin@example.com / customer@example.com).
describe("Reviews (e2e)", () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let restoreAutoConfirm: () => Promise<void>;
  let adminCookies: string[];
  let customerCookies: string[];

  const RUN_ID = Date.now();
  const slug = `review-spec-${RUN_ID}`;
  const emails = {
    buyerA: `review-spec-a-${RUN_ID}@example.com`,
    buyerB: `review-spec-b-${RUN_ID}@example.com`,
    waiting: `review-spec-w-${RUN_ID}@example.com`,
  };
  const password = "correct horse battery staple";
  let productId: string;
  const cookies: Record<keyof typeof emails, string[]> = { buyerA: [], buyerB: [], waiting: [] };

  const api = () => request(app.getHttpServer());
  const reviewsUrl = () => `/api/v1/products/${slug}/reviews`;
  const mineUrl = () => `/api/v1/products/${slug}/reviews/mine`;

  function extractCookies(res: request.Response): string[] {
    const raw: unknown = res.headers["set-cookie"];
    return Array.isArray(raw) ? raw : typeof raw === "string" ? [raw] : [];
  }

  async function login(email: string, pass: string): Promise<string[]> {
    const res = await api().post("/api/v1/auth/login").send({ email, password: pass }).expect(200);
    return extractCookies(res);
  }

  /** Registers a shopper and orders the product; `deliver` takes it all the way to DELIVERED. */
  async function shopperWithOrder(email: string, recipientName: string, deliver: boolean) {
    const registered = await api()
      .post("/api/v1/auth/register")
      .send({ email, password })
      .expect(201);
    const shopper = extractCookies(registered);
    await api()
      .post("/api/v1/cart/items")
      .set("Cookie", shopper)
      .send({ productId, quantity: 1 })
      .expect(201);
    const order = await api()
      .post("/api/v1/orders/checkout")
      .set("Cookie", shopper)
      .send({
        shippingAddress: {
          recipientName,
          phone: "0300 1234567",
          line1: "1 Mall Road",
          city: "Lahore",
          state: "Punjab",
          postalCode: "54000",
          country: "PK",
        },
      })
      .expect(201);
    if (deliver) {
      for (const status of ["CONFIRMED", "SHIPPED", "DELIVERED"]) {
        await api()
          .patch(`/api/v1/orders/${order.body.data.id}/status`)
          .set("Cookie", adminCookies)
          .send({ status })
          .expect(200);
      }
    }
    return shopper;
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

    adminCookies = await login("admin@example.com", "dev-password-123");
    customerCookies = await login("customer@example.com", "dev-password-123");

    const product = await api()
      .post("/api/v1/products")
      .set("Cookie", adminCookies)
      .send({
        name: `Review Spec ${RUN_ID}`,
        slug,
        sku: `REVIEW-SPEC-${RUN_ID}`,
        price: "1500.00",
        status: "ACTIVE",
        initialQuantity: 10,
      })
      .expect(201);
    productId = product.body.data.id as string;

    cookies.buyerA = await shopperWithOrder(emails.buyerA, "Jane Doe", true);
    cookies.buyerB = await shopperWithOrder(emails.buyerB, "Ali", true);
    cookies.waiting = await shopperWithOrder(emails.waiting, "Sara Khan", false);
  });

  afterAll(async () => {
    const users = { user: { email: { in: Object.values(emails) } } };
    await prisma.review.deleteMany({ where: { productId } });
    await prisma.order.deleteMany({ where: users });
    await prisma.cart.deleteMany({ where: users });
    await prisma.user.deleteMany({ where: { email: { in: Object.values(emails) } } });
    await prisma.product.deleteMany({ where: { slug } });
    await restoreAutoConfirm();
    await app.close();
  });

  const EMPTY_SUMMARY = {
    average: null,
    count: 0,
    breakdown: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
  };

  it("starts with no reviews: an empty page and summary, for anyone", async () => {
    const res = await api().get(reviewsUrl()).expect(200);
    expect(res.body.data).toEqual({
      items: [],
      total: 0,
      page: 1,
      pageSize: 10,
      summary: EMPTY_SUMMARY,
    });
  });

  it("404s for a product that doesn't exist", async () => {
    await api().get(`/api/v1/products/no-such-product-${RUN_ID}/reviews`).expect(404);
  });

  it("needs a signed-in shopper to read or write their own review", async () => {
    await api().get(mineUrl()).expect(401);
    await api().put(mineUrl()).send({ rating: 5, authorName: "Anon" }).expect(401);
  });

  it("won't take a review from someone who hasn't received the product", async () => {
    for (const shopper of [customerCookies, cookies.waiting]) {
      const mine = await api().get(mineUrl()).set("Cookie", shopper).expect(200);
      expect(mine.body.data).toMatchObject({ canReview: false, review: null });

      const res = await api()
        .put(mineUrl())
        .set("Cookie", shopper)
        .send({ rating: 5, authorName: "Sara K." })
        .expect(403);
      expect(res.body.error.message).toBe(
        "Only customers who've received this product can review it",
      );
    }
  });

  describe("a buyer's review", () => {
    it("lets a buyer review it, suggesting a name from their delivery details", async () => {
      const before = await api().get(mineUrl()).set("Cookie", cookies.buyerA).expect(200);
      expect(before.body.data).toEqual({ canReview: true, review: null, suggestedName: "Jane D." });

      const res = await api()
        .put(mineUrl())
        .set("Cookie", cookies.buyerA)
        .send({ rating: 4, authorName: "Jane D.", title: "Lovely", body: "Didn't tarnish." })
        .expect(200);
      expect(res.body.data).toMatchObject({
        productId,
        rating: 4,
        title: "Lovely",
        body: "Didn't tarnish.",
        authorName: "Jane D.",
        reply: null,
      });

      const mine = await api().get(mineUrl()).set("Cookie", cookies.buyerA).expect(200);
      expect(mine.body.data.review).toMatchObject({ rating: 4, status: "VISIBLE" });
    });

    it("rejects a review that breaks the rules with 400", async () => {
      await api()
        .put(mineUrl())
        .set("Cookie", cookies.buyerB)
        .send({ rating: 6, authorName: "Ali" })
        .expect(400);
    });

    it("rewrites rather than adds when the buyer reviews again", async () => {
      await api()
        .put(mineUrl())
        .set("Cookie", cookies.buyerB)
        .send({ rating: 5, authorName: "Ali", title: "Perfect" })
        .expect(200);
      const res = await api()
        .put(mineUrl())
        .set("Cookie", cookies.buyerB)
        .send({ rating: 2, authorName: "Ali" })
        .expect(200);
      // A rewrite replaces the whole review: the old title is gone.
      expect(res.body.data).toMatchObject({ rating: 2, title: null });
      expect(await prisma.review.count({ where: { productId } })).toBe(2);
    });

    it("shows visible reviews to everyone, with a summary, never the reviewer's account", async () => {
      const res = await api().get(reviewsUrl()).expect(200);
      expect(res.body.data.summary).toEqual({
        average: 3,
        count: 2,
        breakdown: { 1: 0, 2: 1, 3: 0, 4: 1, 5: 0 },
      });
      expect(res.body.data.items).toHaveLength(2);
      for (const review of res.body.data.items) {
        expect(review).not.toHaveProperty("userId");
        expect(review).not.toHaveProperty("userEmail");
        expect(review).not.toHaveProperty("status");
      }
    });

    it("sorts newest first by default, or by rating either way", async () => {
      const names = async (sort?: string) => {
        const res = await api()
          .get(reviewsUrl())
          .query(sort ? { sort } : {})
          .expect(200);
        return (res.body.data.items as { authorName: string }[]).map((r) => r.authorName);
      };
      expect(await names()).toEqual(["Ali", "Jane D."]);
      expect(await names("highest")).toEqual(["Jane D.", "Ali"]);
      expect(await names("lowest")).toEqual(["Ali", "Jane D."]);
    });

    it("puts the rating on the product, in its page and in listings", async () => {
      const detail = await api().get(`/api/v1/products/${slug}`).expect(200);
      expect(detail.body.data.rating).toEqual({ average: 3, count: 2 });

      const list = await api()
        .get("/api/v1/products")
        .query({ search: `Review Spec ${RUN_ID}` })
        .expect(200);
      expect(list.body.data.items[0].rating).toEqual({ average: 3, count: 2 });
    });
  });

  describe("staff moderation", () => {
    let reviewId: string;

    it("lists every review for staff, with the product and reviewer's email; 403 for customers", async () => {
      await api().get("/api/v1/reviews").set("Cookie", customerCookies).expect(403);

      const res = await api()
        .get("/api/v1/reviews")
        .query({ productId, rating: 4 })
        .set("Cookie", adminCookies)
        .expect(200);
      expect(res.body.data.total).toBe(1);
      expect(res.body.data.items[0]).toMatchObject({
        authorName: "Jane D.",
        status: "VISIBLE",
        userEmail: emails.buyerA,
        product: { id: productId, slug },
      });
      reviewId = res.body.data.items[0].id as string;
    });

    it("replies publicly, and clears the reply", async () => {
      const replied = await api()
        .patch(`/api/v1/reviews/${reviewId}`)
        .set("Cookie", adminCookies)
        .send({ reply: "Thank you, Jane!" })
        .expect(200);
      expect(replied.body.data.reply).toBe("Thank you, Jane!");
      expect(replied.body.data.repliedAt).toEqual(expect.any(String));

      const pub = await api().get(reviewsUrl()).query({ sort: "highest" }).expect(200);
      expect(pub.body.data.items[0].reply).toBe("Thank you, Jane!");

      const cleared = await api()
        .patch(`/api/v1/reviews/${reviewId}`)
        .set("Cookie", adminCookies)
        .send({ reply: null })
        .expect(200);
      expect(cleared.body.data).toMatchObject({ reply: null, repliedAt: null });
    });

    it("hides a review from shoppers and from the rating, but not from its author", async () => {
      await api()
        .patch(`/api/v1/reviews/${reviewId}`)
        .set("Cookie", adminCookies)
        .send({ status: "HIDDEN" })
        .expect(200);

      const pub = await api().get(reviewsUrl()).expect(200);
      expect(pub.body.data.items.map((r: { id: string }) => r.id)).not.toContain(reviewId);
      expect(pub.body.data.summary).toMatchObject({ average: 2, count: 1 });
      const detail = await api().get(`/api/v1/products/${slug}`).expect(200);
      expect(detail.body.data.rating).toEqual({ average: 2, count: 1 });

      const mine = await api().get(mineUrl()).set("Cookie", cookies.buyerA).expect(200);
      expect(mine.body.data.review).toMatchObject({ id: reviewId, status: "HIDDEN" });

      // Rewriting it doesn't bring it back.
      await api()
        .put(mineUrl())
        .set("Cookie", cookies.buyerA)
        .send({ rating: 5, authorName: "Jane D." })
        .expect(200);
      const after = await api().get(mineUrl()).set("Cookie", cookies.buyerA).expect(200);
      expect(after.body.data.review.status).toBe("HIDDEN");
    });

    it("rejects an empty change with 400, and 404s for an unknown review", async () => {
      await api()
        .patch(`/api/v1/reviews/${reviewId}`)
        .set("Cookie", adminCookies)
        .send({})
        .expect(400);
      await api()
        .patch("/api/v1/reviews/0193f1a2-0000-7000-8000-000000000000")
        .set("Cookie", adminCookies)
        .send({ status: "VISIBLE" })
        .expect(404);
      await api()
        .patch(`/api/v1/reviews/${reviewId}`)
        .set("Cookie", customerCookies)
        .send({ status: "VISIBLE" })
        .expect(403);
    });

    it("deletes a review", async () => {
      await api().delete(`/api/v1/reviews/${reviewId}`).set("Cookie", adminCookies).expect(200);
      await api().delete(`/api/v1/reviews/${reviewId}`).set("Cookie", adminCookies).expect(404);
      const mine = await api().get(mineUrl()).set("Cookie", cookies.buyerA).expect(200);
      expect(mine.body.data).toMatchObject({ canReview: true, review: null });
    });
  });

  it("lets a buyer delete their own review", async () => {
    await api().delete(mineUrl()).set("Cookie", cookies.buyerB).expect(200);
    await api().delete(mineUrl()).set("Cookie", cookies.buyerB).expect(404);
    const pub = await api().get(reviewsUrl()).expect(200);
    expect(pub.body.data.summary).toEqual(EMPTY_SUMMARY);
  });
});
