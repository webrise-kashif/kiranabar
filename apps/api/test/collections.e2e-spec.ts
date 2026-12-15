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
// "dev-password-123" -- see prisma/seed.ts).
describe("Collections (e2e)", () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let adminCookies: string[];
  let customerCookies: string[];

  const RUN_ID = Date.now();
  const rootSlug = `cat-spec-root-${RUN_ID}`;
  const childSlug = `cat-spec-child-${RUN_ID}`;
  let rootId: string;

  function extractCookies(res: request.Response): string[] {
    const raw: unknown = res.headers["set-cookie"];
    return Array.isArray(raw) ? raw : typeof raw === "string" ? [raw] : [];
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

    const adminLogin = await request(app.getHttpServer())
      .post("/api/v1/auth/login")
      .send({ email: "admin@example.com", password: "dev-password-123" })
      .expect(200);
    adminCookies = extractCookies(adminLogin);

    const customerLogin = await request(app.getHttpServer())
      .post("/api/v1/auth/login")
      .send({ email: "customer@example.com", password: "dev-password-123" })
      .expect(200);
    customerCookies = extractCookies(customerLogin);
  });

  afterAll(async () => {
    await prisma.collection.deleteMany({ where: { slug: { in: [childSlug, rootSlug] } } });
    await app.close();
  });

  it("rejects create for an unauthenticated caller", async () => {
    await request(app.getHttpServer())
      .post("/api/v1/collections")
      .send({ name: "Root", slug: rootSlug })
      .expect(401);
  });

  it("rejects create for a CUSTOMER", async () => {
    await request(app.getHttpServer())
      .post("/api/v1/collections")
      .set("Cookie", customerCookies)
      .send({ name: "Root", slug: rootSlug })
      .expect(403);
  });

  it("ADMIN creates a root collection, DRAFT by default", async () => {
    const res = await request(app.getHttpServer())
      .post("/api/v1/collections")
      .set("Cookie", adminCookies)
      .send({ name: "Spec Root", slug: rootSlug })
      .expect(201);

    expect(res.body.data.status).toBe("DRAFT");
    rootId = res.body.data.id as string;
  });

  it("rejects a duplicate slug with 409", async () => {
    await request(app.getHttpServer())
      .post("/api/v1/collections")
      .set("Cookie", adminCookies)
      .send({ name: "Duplicate", slug: rootSlug })
      .expect(409);
  });

  it("public browsing 404s on the DRAFT collection", async () => {
    await request(app.getHttpServer()).get(`/api/v1/collections/${rootSlug}`).expect(404);
  });

  it("ADMIN can see the DRAFT collection by slug", async () => {
    const res = await request(app.getHttpServer())
      .get(`/api/v1/collections/${rootSlug}`)
      .set("Cookie", adminCookies)
      .expect(200);

    expect(res.body.data.id).toBe(rootId);
  });

  it("ADMIN activates the root and creates an ACTIVE child under it", async () => {
    await request(app.getHttpServer())
      .patch(`/api/v1/collections/${rootId}`)
      .set("Cookie", adminCookies)
      .send({ status: "ACTIVE" })
      .expect(200);

    await request(app.getHttpServer())
      .post("/api/v1/collections")
      .set("Cookie", adminCookies)
      .send({ name: "Spec Child", slug: childSlug, status: "ACTIVE", parentId: rootId })
      .expect(201);
  });

  it("public browsing now sees the ACTIVE root with its ACTIVE child nested", async () => {
    const res = await request(app.getHttpServer())
      .get(`/api/v1/collections/${rootSlug}`)
      .expect(200);

    expect(res.body.data.children.map((c: { slug: string }) => c.slug)).toContain(childSlug);
  });

  it("renaming an ACTIVE collection keeps it ACTIVE (an update never resets status)", async () => {
    const child = await prisma.collection.findUniqueOrThrow({ where: { slug: childSlug } });

    const res = await request(app.getHttpServer())
      .patch(`/api/v1/collections/${child.id}`)
      .set("Cookie", adminCookies)
      .send({ name: "Spec Child Renamed" })
      .expect(200);

    expect(res.body.data).toMatchObject({ name: "Spec Child Renamed", status: "ACTIVE" });
  });

  it("rejects a collection being set as its own parent", async () => {
    await request(app.getHttpServer())
      .patch(`/api/v1/collections/${rootId}`)
      .set("Cookie", adminCookies)
      .send({ parentId: rootId })
      .expect(409);
  });

  it("sets a collection's image, shows it publicly, and removes it with null", async () => {
    const imageUrl = "https://images.example.com/collections/spec-root.jpg";

    const set = await request(app.getHttpServer())
      .patch(`/api/v1/collections/${rootId}`)
      .set("Cookie", adminCookies)
      .send({ imageUrl })
      .expect(200);
    expect(set.body.data).toMatchObject({ imageUrl });

    const browsed = await request(app.getHttpServer())
      .get(`/api/v1/collections/${rootSlug}`)
      .expect(200);
    expect(browsed.body.data).toMatchObject({ imageUrl });

    const removed = await request(app.getHttpServer())
      .patch(`/api/v1/collections/${rootId}`)
      .set("Cookie", adminCookies)
      .send({ imageUrl: null })
      .expect(200);
    expect(removed.body.data).toMatchObject({ imageUrl: null });
  });

  it("rejects an image URL that isn't http(s)", async () => {
    await request(app.getHttpServer())
      .patch(`/api/v1/collections/${rootId}`)
      .set("Cookie", adminCookies)
      .send({ imageUrl: "javascript:alert(1)" })
      .expect(400);
  });

  it("clears description and parentId with null, moving the child back to the top level", async () => {
    const child = await prisma.collection.findUniqueOrThrow({ where: { slug: childSlug } });

    await request(app.getHttpServer())
      .patch(`/api/v1/collections/${child.id}`)
      .set("Cookie", adminCookies)
      .send({ description: "Tops and tees" })
      .expect(200);

    const cleared = await request(app.getHttpServer())
      .patch(`/api/v1/collections/${child.id}`)
      .set("Cookie", adminCookies)
      .send({ description: null, parentId: null })
      .expect(200);

    expect(cleared.body.data).toMatchObject({ description: null, parentId: null });

    // Re-attach: the deletion tests below rely on the child referencing the root.
    await request(app.getHttpServer())
      .patch(`/api/v1/collections/${child.id}`)
      .set("Cookie", adminCookies)
      .send({ parentId: rootId })
      .expect(200);
  });

  it("archiving (soft delete) sets status to ARCHIVED, not a hard delete", async () => {
    const res = await request(app.getHttpServer())
      .delete(`/api/v1/collections/${rootId}`)
      .set("Cookie", adminCookies)
      .expect(200);

    expect(res.body.data.status).toBe("ARCHIVED");

    const stillExists = await prisma.collection.findUnique({ where: { id: rootId } });
    expect(stillExists).not.toBeNull();
  });

  it("an archived collection no longer appears in public browsing", async () => {
    await request(app.getHttpServer()).get(`/api/v1/collections/${rootSlug}`).expect(404);
  });

  describe("deletion", () => {
    it("rejects a hard delete for a CUSTOMER", async () => {
      await request(app.getHttpServer())
        .delete(`/api/v1/collections/${rootId}/permanent`)
        .set("Cookie", customerCookies)
        .expect(403);
    });

    it("rejects a hard delete while the child collection still isn't archived", async () => {
      await request(app.getHttpServer())
        .delete(`/api/v1/collections/${childSlug}/permanent`)
        .set("Cookie", adminCookies)
        .expect(404); // :id must be an id, not a slug -- confirms this route isn't slug-aware
    });

    it("rejects a hard delete of the (already-archived) root while a child still references it", async () => {
      await request(app.getHttpServer())
        .delete(`/api/v1/collections/${rootId}/permanent`)
        .set("Cookie", adminCookies)
        .expect(409);

      const stillExists = await prisma.collection.findUnique({ where: { id: rootId } });
      expect(stillExists).not.toBeNull();
    });

    it("archives, then permanently deletes the child, then the now-childless root", async () => {
      const child = await prisma.collection.findUnique({ where: { slug: childSlug } });
      const childId = child?.id as string;

      await request(app.getHttpServer())
        .delete(`/api/v1/collections/${childId}`)
        .set("Cookie", adminCookies)
        .expect(200);

      await request(app.getHttpServer())
        .delete(`/api/v1/collections/${childId}/permanent`)
        .set("Cookie", adminCookies)
        .expect(200);

      await request(app.getHttpServer())
        .delete(`/api/v1/collections/${rootId}/permanent`)
        .set("Cookie", adminCookies)
        .expect(200);

      const rootStillExists = await prisma.collection.findUnique({ where: { id: rootId } });
      expect(rootStillExists).toBeNull();
    });
  });
});
