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

// The Web Store and the Admin Portal call the same API, so a browser holds
// one set of cookies for both. The Admin Portal says who it is
// (X-Client-App: admin) and gets cookies of its own, so signing in or out
// of one never touches the other. Requires a migrated, seeded database.
describe("Separate store and admin sessions (e2e)", () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const RUN = Date.now();
  const slug = `sessions-spec-${RUN}`;
  const ADMIN = { email: "admin@example.com", password: "dev-password-123" };
  const CUSTOMER = { email: "customer@example.com", password: "dev-password-123" };
  const AS_ADMIN = { "X-Client-App": "admin" };

  const http = () => request(app.getHttpServer());

  /** name -> value, for each cookie the response set (an empty value clears it). */
  function setCookies(res: request.Response): Record<string, string> {
    const raw: unknown = res.headers["set-cookie"];
    const list = Array.isArray(raw) ? raw : typeof raw === "string" ? [raw] : [];
    const map: Record<string, string> = {};
    for (const cookie of list as string[]) {
      const [pair] = cookie.split(";");
      const index = (pair ?? "").indexOf("=");
      map[(pair ?? "").slice(0, index)] = (pair ?? "").slice(index + 1);
    }
    return map;
  }

  /** A Cookie header carrying these name/value pairs. */
  const jar = (...maps: Record<string, string>[]) =>
    maps
      .flatMap((map) => Object.entries(map))
      .map(([name, value]) => `${name}=${value}`)
      .join("; ");

  const storeLogin = async () =>
    setCookies(await http().post("/api/v1/auth/login").send(CUSTOMER).expect(200));
  const adminLogin = async (cookie = "") =>
    setCookies(
      await http()
        .post("/api/v1/auth/login")
        .set(AS_ADMIN)
        .set("Cookie", cookie)
        .send(ADMIN)
        .expect(200),
    );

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
  });

  afterAll(async () => {
    await prisma.product.deleteMany({ where: { slug } });
    await app.close();
  });

  it("signs the admin in with cookies of its own, leaving the store's alone", async () => {
    const admin = await adminLogin();

    expect(admin.admin_access_token).toBeTruthy();
    expect(admin.admin_refresh_token).toBeTruthy();
    expect(admin).not.toHaveProperty("access_token");
    expect(admin).not.toHaveProperty("refresh_token");
  });

  it("knows each app's user from that app's cookies only", async () => {
    const store = await storeLogin();
    const admin = await adminLogin();
    const both = jar(store, admin);

    const asStore = await http().get("/api/v1/auth/me").set("Cookie", both).expect(200);
    const asAdmin = await http()
      .get("/api/v1/auth/me")
      .set(AS_ADMIN)
      .set("Cookie", both)
      .expect(200);

    expect(asStore.body.data.user.email).toBe(CUSTOMER.email);
    expect(asAdmin.body.data.user.email).toBe(ADMIN.email);
  });

  it("doesn't let the store use the admin's session, or the admin the store's", async () => {
    const store = await storeLogin();
    const admin = await adminLogin();

    await http().get("/api/v1/auth/me").set("Cookie", jar(admin)).expect(401);
    await http().get("/api/v1/auth/me").set(AS_ADMIN).set("Cookie", jar(store)).expect(401);
  });

  it("signing out of the store leaves the admin signed in", async () => {
    const store = await storeLogin();
    const admin = await adminLogin();

    const out = await http()
      .post("/api/v1/auth/logout")
      .set("Cookie", jar(store, admin))
      .send({})
      .expect(200);

    // Only the store's cookies are cleared...
    const cleared = setCookies(out);
    expect(cleared).toHaveProperty("access_token", "");
    expect(cleared).not.toHaveProperty("admin_access_token");
    // ...and the admin's session still refreshes.
    const refreshed = await http()
      .post("/api/v1/auth/refresh")
      .set(AS_ADMIN)
      .set("Cookie", jar(admin))
      .send({})
      .expect(200);
    expect(setCookies(refreshed).admin_access_token).toBeTruthy();
  });

  it("signing out of the admin leaves the store signed in", async () => {
    const store = await storeLogin();
    const admin = await adminLogin();

    const out = await http()
      .post("/api/v1/auth/logout")
      .set(AS_ADMIN)
      .set("Cookie", jar(store, admin))
      .send({})
      .expect(200);

    const cleared = setCookies(out);
    expect(cleared).toHaveProperty("admin_access_token", "");
    expect(cleared).not.toHaveProperty("access_token");
    await http()
      .post("/api/v1/auth/refresh")
      .set(AS_ADMIN)
      .set("Cookie", jar(admin))
      .send({})
      .expect(401);
    await http().post("/api/v1/auth/refresh").set("Cookie", jar(store)).send({}).expect(200);
  });

  it("refreshes the admin's session into the admin's cookies", async () => {
    const admin = await adminLogin();

    const refreshed = setCookies(
      await http()
        .post("/api/v1/auth/refresh")
        .set(AS_ADMIN)
        .set("Cookie", jar(admin))
        .send({})
        .expect(200),
    );

    expect(refreshed.admin_access_token).toBeTruthy();
    expect(refreshed.admin_refresh_token).toBeTruthy();
    expect(refreshed).not.toHaveProperty("access_token");
  });

  it("signing in to the admin doesn't take the store's guest cart", async () => {
    const adminCookies = await adminLogin();
    const product = await http()
      .post("/api/v1/products")
      .set(AS_ADMIN)
      .set("Cookie", jar(adminCookies))
      .send({
        name: `Sessions Spec ${RUN}`,
        slug,
        sku: `SESSIONS-SPEC-${RUN}`,
        price: "100.00",
        status: "ACTIVE",
        initialQuantity: 5,
      })
      .expect(201);
    const guest = setCookies(
      await http()
        .post("/api/v1/cart/items")
        .send({ productId: product.body.data.id, quantity: 1 })
        .expect(201),
    );

    const signedIn = await adminLogin(jar(guest));

    // The guest's cart cookie stays, and so does their cart.
    expect(signedIn).not.toHaveProperty("guest_cart_token");
    const cart = await http().get("/api/v1/cart").set("Cookie", jar(guest)).expect(200);
    expect(cart.body.data.items).toHaveLength(1);
  });
});
