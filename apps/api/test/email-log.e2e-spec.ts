import { VersioningType, type INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import cookieParser from "cookie-parser";
import { ZodValidationPipe } from "nestjs-zod";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { AppModule } from "../src/app.module";
import { HttpExceptionFilter } from "../src/common/filters/http-exception.filter";
import { ResponseEnvelopeInterceptor } from "../src/common/interceptors/response-envelope.interceptor";
import { PrismaService } from "../src/prisma/prisma.service";
import { withoutAutoConfirm } from "./support/auto-confirm";

// Every email the store tries to send is logged for staff. Requires a
// migrated, seeded database.
describe("Email log (e2e)", () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let restoreAutoConfirm: () => Promise<void>;
  let adminCookies: string[];
  let customerCookies: string[];
  const RUN = Date.now();
  const slug = `email-log-spec-${RUN}`;
  const guestEmail = `email-log-spec-${RUN}@example.com`;
  let orderId: string;

  const api = () => request(app.getHttpServer());
  const cookiesOf = (res: request.Response): string[] => {
    const raw: unknown = res.headers["set-cookie"];
    return Array.isArray(raw) ? raw : typeof raw === "string" ? [raw] : [];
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
          name: `Email Log Spec ${RUN}`,
          slug,
          sku: `EMAIL-LOG-SPEC-${RUN}`,
          price: "100.00",
          status: "ACTIVE",
          initialQuantity: 50,
        })
        .expect(201)
    ).body.data.id as string;

    const guest = request.agent(app.getHttpServer());
    await guest.post("/api/v1/cart/items").send({ productId, quantity: 1 }).expect(201);
    orderId = (
      await guest
        .post("/api/v1/orders/checkout")
        .send({
          email: guestEmail,
          shippingAddress: {
            recipientName: "Ayesha Khan",
            phone: "0300 1234567",
            line1: "12 Mall Road",
            city: "Lahore",
            state: "Punjab",
          },
        })
        .expect(201)
    ).body.data.id as string;
  });

  afterAll(async () => {
    await prisma.emailLog.deleteMany({ where: { orderId } });
    await prisma.order.deleteMany({ where: { id: orderId } });
    await prisma.product.deleteMany({ where: { slug } });
    await restoreAutoConfirm();
    await app.close();
  });

  it("is staff-only", async () => {
    await api().get("/api/v1/emails").expect(401);
    await api().get("/api/v1/emails").set("Cookie", customerCookies).expect(403);
  });

  it("logs the emails an order sends, findable by that order", async () => {
    // Sent in the background after checkout.
    let items: { to: string; kind: string; status: string; id: string }[] = [];
    await vi.waitFor(async () => {
      const res = await api()
        .get(`/api/v1/emails?orderId=${orderId}`)
        .set("Cookie", adminCookies)
        .expect(200);
      items = res.body.data.items;
      expect(items.map((item) => item.kind).sort()).toEqual(["NEW_ORDER_TO_STORE", "ORDER_PLACED"]);
    });

    const confirmation = items.find((item) => item.kind === "ORDER_PLACED")!;
    expect(confirmation).toMatchObject({ to: guestEmail, orderId });
    // SAVED where EMAIL_PROVIDER=log (saved to a file), NOT_SENT where it's
    // none -- never SENT, since no email leaves a test run.
    expect(["SAVED", "NOT_SENT"]).toContain(confirmation.status);
  });

  it("shows one in full, with the guest's private order link hidden", async () => {
    const list = await api()
      .get(`/api/v1/emails?orderId=${orderId}`)
      .set("Cookie", adminCookies)
      .expect(200);
    const id = (list.body.data.items as { id: string; kind: string }[]).find(
      (item) => item.kind === "ORDER_PLACED",
    )!.id;

    const res = await api().get(`/api/v1/emails/${id}`).set("Cookie", adminCookies).expect(200);

    expect(res.body.data.html).toContain("token=[hidden]");
    expect(res.body.data.html).not.toMatch(/token=[0-9a-f]{16,}/);
    await api()
      .get("/api/v1/emails/01938a4b-0000-7000-8000-00000000dead")
      .set("Cookie", adminCookies)
      .expect(404);
  });
});
