import { VersioningType, type INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import type { EmailWording } from "@prisma/client";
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

// Staff change what customer emails say from the admin. Requires a
// migrated, seeded database.
describe("Email wording (e2e)", () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let restoreAutoConfirm: () => Promise<void>;
  let adminCookies: string[];
  let customerCookies: string[];
  let before: EmailWording | null;
  const RUN = Date.now();
  const slug = `wording-spec-${RUN}`;
  const buyerEmail = `wording-spec-${RUN}@example.com`;
  let productId: string;
  let orderId: string;

  const SHIPPED = {
    subject: "{order} has left our shop",
    heading: "Good news, {name}",
    message: "It's with the courier.\n\nKeep your phone close.",
  };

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
    prisma = app.get(PrismaService);
    restoreAutoConfirm = await withoutAutoConfirm(prisma);
    // Whatever staff set locally is put back afterwards.
    before = await prisma.emailWording.findUnique({ where: { kind: "ORDER_SHIPPED" } });

    adminCookies = await login("admin@example.com");
    customerCookies = await login("customer@example.com");
  });

  afterAll(async () => {
    await prisma.emailWording.deleteMany({ where: { kind: "ORDER_SHIPPED" } });
    if (before) await prisma.emailWording.create({ data: before });
    if (orderId) await prisma.order.deleteMany({ where: { id: orderId } });
    await prisma.user.deleteMany({ where: { email: buyerEmail } });
    await prisma.product.deleteMany({ where: { slug } });
    await restoreAutoConfirm();
    await app.close();
  });

  it("is staff-only", async () => {
    const signedOut = await api().get("/api/v1/settings/emails").expect(401);
    expect(signedOut.body.error.code).toBeDefined();
    await api().get("/api/v1/settings/emails").set("Cookie", customerCookies).expect(403);
    await api()
      .put("/api/v1/settings/emails/ORDER_SHIPPED")
      .set("Cookie", customerCookies)
      .send(SHIPPED)
      .expect(403);
    await api()
      .delete("/api/v1/settings/emails/ORDER_SHIPPED")
      .set("Cookie", customerCookies)
      .expect(403);
  });

  it("lists every customer email's wording", async () => {
    const res = await api().get("/api/v1/settings/emails").set("Cookie", adminCookies).expect(200);

    expect(res.body.data.map((email: { kind: string }) => email.kind)).toEqual([
      "ORDER_PLACED",
      "ORDER_CONFIRMED",
      "ORDER_SHIPPED",
      "ORDER_DELIVERED",
      "ORDER_CANCELLED",
      "REVIEW_REMINDER",
      "REFUND_SENT",
    ]);
    expect(res.body.data[0]).toMatchObject({
      kind: "ORDER_PLACED",
      subject: expect.any(String),
      heading: expect.any(String),
      message: expect.any(String),
      isDefault: expect.any(Boolean),
    });
  });

  it("saves new wording, and rejects wording a customer must never see", async () => {
    const saved = await api()
      .put("/api/v1/settings/emails/ORDER_SHIPPED")
      .set("Cookie", adminCookies)
      .send(SHIPPED)
      .expect(200);
    expect(saved.body.data).toEqual({ kind: "ORDER_SHIPPED", isDefault: false, ...SHIPPED });

    const typo = await api()
      .put("/api/v1/settings/emails/ORDER_SHIPPED")
      .set("Cookie", adminCookies)
      .send({ ...SHIPPED, subject: "Order {ordr}" })
      .expect(400);
    expect(typo.body.error.code).toBeDefined();

    await api()
      .put("/api/v1/settings/emails/NEW_ORDER_TO_STORE")
      .set("Cookie", adminCookies)
      .send(SHIPPED)
      .expect(404);
  });

  it("sends a customer the staff's wording when their order moves on", async () => {
    productId = (
      await api()
        .post("/api/v1/products")
        .set("Cookie", adminCookies)
        .send({
          name: `Wording Spec ${RUN}`,
          slug,
          sku: `WORDING-SPEC-${RUN}`,
          price: "1000.00",
          status: "ACTIVE",
          initialQuantity: 5,
        })
        .expect(201)
    ).body.data.id as string;
    const buyer = cookiesOf(
      await api()
        .post("/api/v1/auth/register")
        .send({ email: buyerEmail, password: "correct horse battery" })
        .expect(201),
    );
    await api().post("/api/v1/cart/items").set("Cookie", buyer).send({ productId, quantity: 1 });
    orderId = (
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
        .expect(201)
    ).body.data.id as string;
    await api()
      .patch(`/api/v1/orders/${orderId}/status`)
      .set("Cookie", adminCookies)
      .send({ status: "CONFIRMED" })
      .expect(200);

    const send = vi.spyOn(app.get(EmailService), "send");
    try {
      await api()
        .patch(`/api/v1/orders/${orderId}/status`)
        .set("Cookie", adminCookies)
        .send({ status: "SHIPPED" })
        .expect(200);

      await vi.waitFor(() => {
        const mine = send.mock.calls
          .map(([email]) => email as EmailMessage)
          .filter((email) => email.to === buyerEmail);
        // (The "confirmed" email from the step before is sent in the
        // background, so it can land here too.)
        const shipped = mine.find((email) => / has left our shop$/.test(email.subject));
        expect(shipped?.subject).toMatch(/^#[0-9A-F]{8} has left our shop$/);
        expect(shipped?.html).toContain("Good news, Ayesha Khan");
      });
    } finally {
      send.mockRestore();
    }
  });

  it("goes back to the default wording", async () => {
    const reset = await api()
      .delete("/api/v1/settings/emails/ORDER_SHIPPED")
      .set("Cookie", adminCookies)
      .expect(200);
    expect(reset.body.data).toMatchObject({
      kind: "ORDER_SHIPPED",
      isDefault: true,
      subject: "Your order {order} is on its way",
    });
  });
});
