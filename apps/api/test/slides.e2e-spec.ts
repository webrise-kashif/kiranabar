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
// seed run (admin@example.com / customer@example.com, password
// "dev-password-123"). The database may already hold real slides, so these
// tests only make claims about the slides they create.
describe("Slides (e2e)", () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let adminCookies: string[];
  let customerCookies: string[];

  const RUN_ID = Date.now();
  const IMAGE = `https://cdn.example.com/slides/${RUN_ID}.jpg`;
  const DAY = 24 * 60 * 60 * 1000;
  const created: string[] = [];

  function extractCookies(res: request.Response): string[] {
    const raw: unknown = res.headers["set-cookie"];
    return Array.isArray(raw) ? raw : typeof raw === "string" ? [raw] : [];
  }

  async function login(email: string): Promise<string[]> {
    const res = await request(app.getHttpServer())
      .post("/api/v1/auth/login")
      .send({ email, password: "dev-password-123" })
      .expect(200);
    return extractCookies(res);
  }

  async function createSlide(body: Record<string, unknown>) {
    const res = await request(app.getHttpServer())
      .post("/api/v1/slides")
      .set("Cookie", adminCookies)
      .send({ imageUrl: IMAGE, ...body })
      .expect(201);
    created.push(res.body.data.id as string);
    return res.body.data as { id: string; position: number; heading: string | null };
  }

  const ids = (res: request.Response) => (res.body.data as { id: string }[]).map((s) => s.id);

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
    adminCookies = await login("admin@example.com");
    customerCookies = await login("customer@example.com");
  });

  afterAll(async () => {
    await prisma.slide.deleteMany({ where: { id: { in: created } } });
    await app.close();
  });

  describe("managing slides", () => {
    it("requires staff: 401 signed out, 403 for a customer", async () => {
      await request(app.getHttpServer())
        .post("/api/v1/slides")
        .send({ imageUrl: IMAGE })
        .expect(401);
      await request(app.getHttpServer())
        .post("/api/v1/slides")
        .set("Cookie", customerCookies)
        .send({ imageUrl: IMAGE })
        .expect(403);
      await request(app.getHttpServer()).get("/api/v1/slides/all").expect(401);
      await request(app.getHttpServer())
        .get("/api/v1/slides/all")
        .set("Cookie", customerCookies)
        .expect(403);
    });

    it("creates a slide at the end of the slideshow", async () => {
      const first = await createSlide({ heading: `First ${RUN_ID}` });
      const second = await createSlide({
        heading: `Second ${RUN_ID}`,
        text: "Up to 50% off",
        buttonLabel: "Shop now",
        buttonUrl: "/products",
      });

      expect(second.position).toBeGreaterThan(first.position);
      expect(second).toMatchObject({
        imageUrl: IMAGE,
        mobileImageUrl: null,
        buttonLabel: "Shop now",
        buttonUrl: "/products",
        isActive: true,
        startsAt: null,
        endsAt: null,
      });
    });

    it("rejects an invalid slide with 400", async () => {
      const res = await request(app.getHttpServer())
        .post("/api/v1/slides")
        .set("Cookie", adminCookies)
        .send({ imageUrl: IMAGE, buttonLabel: "Shop now" })
        .expect(400);

      expect(res.body.error).toMatchObject({ code: expect.any(String) });
    });

    it("gets one slide for editing, and 404s an unknown one", async () => {
      const slide = await createSlide({ heading: `Edit me ${RUN_ID}` });

      const res = await request(app.getHttpServer())
        .get(`/api/v1/slides/${slide.id}`)
        .set("Cookie", adminCookies)
        .expect(200);
      expect(res.body.data).toMatchObject({ id: slide.id, heading: `Edit me ${RUN_ID}` });

      await request(app.getHttpServer())
        .get("/api/v1/slides/01a2790f-0000-7000-8000-000000000000")
        .set("Cookie", adminCookies)
        .expect(404);
    });

    it("updates a slide, clearing fields with null", async () => {
      const slide = await createSlide({ heading: "Old", text: "Old text" });

      const res = await request(app.getHttpServer())
        .patch(`/api/v1/slides/${slide.id}`)
        .set("Cookie", adminCookies)
        .send({ heading: "New", text: null })
        .expect(200);

      expect(res.body.data).toMatchObject({ heading: "New", text: null });
    });

    it("checks an update against what's already stored (400)", async () => {
      const slide = await createSlide({ startsAt: new Date(Date.now() + 10 * DAY).toISOString() });

      await request(app.getHttpServer())
        .patch(`/api/v1/slides/${slide.id}`)
        .set("Cookie", adminCookies)
        .send({ endsAt: new Date(Date.now() + DAY).toISOString() })
        .expect(400);
    });

    it("reorders every slide at once", async () => {
      const all = await request(app.getHttpServer())
        .get("/api/v1/slides/all")
        .set("Cookie", adminCookies)
        .expect(200);
      const order = ids(all);
      // Swap this run's first two slides; leave everything else where it is.
      const [a, b] = created;
      const swapped = order.map((id) => (id === a ? b! : id === b ? a! : id));

      const res = await request(app.getHttpServer())
        .put("/api/v1/slides/order")
        .set("Cookie", adminCookies)
        .send({ ids: swapped })
        .expect(200);

      expect(ids(res)).toEqual(swapped);
    });

    it("rejects a reorder that doesn't list every slide exactly once (400)", async () => {
      await request(app.getHttpServer())
        .put("/api/v1/slides/order")
        .set("Cookie", adminCookies)
        .send({ ids: [created[0]] })
        .expect(400);
    });

    it("deletes a slide", async () => {
      const slide = await createSlide({ heading: "Delete me" });

      await request(app.getHttpServer())
        .delete(`/api/v1/slides/${slide.id}`)
        .set("Cookie", adminCookies)
        .expect(200);
      await request(app.getHttpServer())
        .get(`/api/v1/slides/${slide.id}`)
        .set("Cookie", adminCookies)
        .expect(404);
    });
  });

  describe("the public slideshow", () => {
    it("shows only switched-on slides within their dates, to everyone, staff included", async () => {
      const live = await createSlide({ heading: "Live" });
      const hidden = await createSlide({ heading: "Hidden", isActive: false });
      const upcoming = await createSlide({
        heading: "Upcoming",
        startsAt: new Date(Date.now() + DAY).toISOString(),
      });
      const ended = await createSlide({
        heading: "Ended",
        startsAt: new Date(Date.now() - 2 * DAY).toISOString(),
        endsAt: new Date(Date.now() - DAY).toISOString(),
      });
      const running = await createSlide({
        heading: "Running",
        startsAt: new Date(Date.now() - DAY).toISOString(),
        endsAt: new Date(Date.now() + DAY).toISOString(),
      });

      for (const cookies of [[], adminCookies]) {
        const res = await request(app.getHttpServer())
          .get("/api/v1/slides")
          .set("Cookie", cookies)
          .expect(200);
        const shown = ids(res);
        expect(shown).toContain(live.id);
        expect(shown).toContain(running.id);
        expect(shown).not.toContain(hidden.id);
        expect(shown).not.toContain(upcoming.id);
        expect(shown).not.toContain(ended.id);
        // In display order.
        expect(shown.indexOf(live.id)).toBeLessThan(shown.indexOf(running.id));
      }

      const all = await request(app.getHttpServer())
        .get("/api/v1/slides/all")
        .set("Cookie", adminCookies)
        .expect(200);
      expect(ids(all)).toEqual(expect.arrayContaining([hidden.id, upcoming.id, ended.id]));
    });
  });
});
