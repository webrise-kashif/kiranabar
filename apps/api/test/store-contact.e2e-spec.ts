import { VersioningType, type INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import cookieParser from "cookie-parser";
import { ZodValidationPipe } from "nestjs-zod";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AppModule } from "../src/app.module";
import { PrismaService } from "../src/prisma/prisma.service";
import { StoreContactService } from "../src/settings/store-contact.service";
import { HttpExceptionFilter } from "../src/common/filters/http-exception.filter";
import { ResponseEnvelopeInterceptor } from "../src/common/interceptors/response-envelope.interceptor";

// The store's contact details: public to read, staff-only to change.
// Requires a migrated, seeded database.
describe("Store contact details (e2e)", () => {
  let app: INestApplication;
  let adminCookies: string[];
  let customerCookies: string[];
  let original: Record<string, string>;

  const api = () => request(app.getHttpServer());
  const cookiesOf = (res: request.Response): string[] => {
    const raw: unknown = res.headers["set-cookie"];
    return Array.isArray(raw) ? raw : typeof raw === "string" ? [raw] : [];
  };
  const login = async (email: string) =>
    cookiesOf(
      await api()
        .post("/api/v1/auth/login")
        .send({ email, password: "dev-password-123" })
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
    adminCookies = await login("admin@example.com");
    customerCookies = await login("customer@example.com");
    original = (await api().get("/api/v1/settings/contact").expect(200)).body.data;
  });

  afterAll(async () => {
    // Put the store's real details back.
    await api().put("/api/v1/settings/contact").set("Cookie", adminCookies).send(original);
    await app.close();
  });

  it("is public to read", async () => {
    const res = await api().get("/api/v1/settings/contact").expect(200);

    expect(res.body.data).toEqual({
      phone: expect.stringMatching(/^\+923\d{9}$/),
      whatsapp: expect.stringMatching(/^\+923\d{9}$/),
      email: expect.any(String),
      location: expect.any(String),
      hours: expect.any(String),
    });
  });

  it("can only be changed by staff", async () => {
    await api().put("/api/v1/settings/contact").send(original).expect(401);
    await api()
      .put("/api/v1/settings/contact")
      .set("Cookie", customerCookies)
      .send(original)
      .expect(403);
  });

  it("refuses a number that isn't a Pakistani mobile", async () => {
    const res = await api()
      .put("/api/v1/settings/contact")
      .set("Cookie", adminCookies)
      .send({ ...original, phone: "12345" })
      .expect(400);
    expect(res.body.error).toBeDefined();
  });

  it("saves new details, tidying the numbers, and shows them to everyone", async () => {
    await api()
      .put("/api/v1/settings/contact")
      .set("Cookie", adminCookies)
      .send({ ...original, phone: "0300 1234567", hours: "Every day, 9 AM – 9 PM" })
      .expect(200);

    const res = await api().get("/api/v1/settings/contact").expect(200);
    expect(res.body.data).toMatchObject({
      phone: "+923001234567",
      hours: "Every day, 9 AM – 9 PM",
    });
  });

  it("survives many first reads at once, before the details were ever saved", async () => {
    // A fresh database has no row yet; every store page asks at the same moment.
    const prisma = app.get(PrismaService);
    const service = app.get(StoreContactService);

    // A race doesn't lose every time: start fresh a few times over.
    for (let round = 0; round < 5; round++) {
      await prisma.storeContact.deleteMany();
      const reads = await Promise.allSettled(Array.from({ length: 30 }, () => service.get()));

      expect(reads.filter((read) => read.status === "rejected")).toEqual([]);
    }
    expect(await prisma.storeContact.count()).toBe(1);
  });
});
