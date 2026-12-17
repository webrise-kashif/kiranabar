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
import { ReviewRemindersService } from "../src/reviews/review-reminders.service";

// A few days after delivery, account customers are emailed to review what
// they bought. Requires a migrated, seeded database.
describe("Review reminders (e2e)", () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let restoreAutoConfirm: () => Promise<void>;
  let reminders: ReviewRemindersService;
  let adminCookies: string[];
  const RUN = Date.now();
  const slug = `reminder-spec-${RUN}`;
  const buyerEmail = `reminder-spec-${RUN}@example.com`;
  const guestEmail = `reminder-spec-guest-${RUN}@example.com`;
  let productId: string;
  let accountOrderId: string;
  let guestOrderId: string;

  const api = () => request(app.getHttpServer());
  const ADDRESS = {
    recipientName: "Ayesha Khan",
    phone: "0300 1234567",
    line1: "12 Mall Road",
    city: "Lahore",
    state: "Punjab",
  };
  const cookiesOf = (res: request.Response): string[] => {
    const raw: unknown = res.headers["set-cookie"];
    return Array.isArray(raw) ? raw : typeof raw === "string" ? [raw] : [];
  };
  const deliver = async (orderId: string) => {
    for (const status of ["CONFIRMED", "SHIPPED", "DELIVERED"]) {
      await api()
        .patch(`/api/v1/orders/${orderId}/status`)
        .set("Cookie", adminCookies)
        .send({ status })
        .expect(200);
    }
  };
  /** The reminders the mailer was handed since the spy started. */
  const remindersSent = (send: { mock: { calls: [EmailMessage][] } }): EmailMessage[] =>
    send.mock.calls
      .map(([email]) => email)
      .filter((email) => email.subject.startsWith("How's your order"));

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
    reminders = app.get(ReviewRemindersService);

    adminCookies = cookiesOf(
      await api()
        .post("/api/v1/auth/login")
        .send({ email: "admin@example.com", password: "dev-password-123" })
        .expect(200),
    );
    productId = (
      await api()
        .post("/api/v1/products")
        .set("Cookie", adminCookies)
        .send({
          name: `Reminder Spec ${RUN}`,
          slug,
          sku: `REMINDER-SPEC-${RUN}`,
          price: "1000.00",
          status: "ACTIVE",
          initialQuantity: 10,
        })
        .expect(201)
    ).body.data.id as string;

    // An account customer's order, and a guest's.
    const buyer = cookiesOf(
      await api()
        .post("/api/v1/auth/register")
        .send({ email: buyerEmail, password: "correct horse battery" })
        .expect(201),
    );
    await api().post("/api/v1/cart/items").set("Cookie", buyer).send({ productId, quantity: 1 });
    accountOrderId = (
      await api()
        .post("/api/v1/orders/checkout")
        .set("Cookie", buyer)
        .send({ shippingAddress: ADDRESS })
        .expect(201)
    ).body.data.id as string;

    const guest = request.agent(app.getHttpServer());
    await guest.post("/api/v1/cart/items").send({ productId, quantity: 1 }).expect(201);
    guestOrderId = (
      await guest
        .post("/api/v1/orders/checkout")
        .send({ email: guestEmail, shippingAddress: ADDRESS })
        .expect(201)
    ).body.data.id as string;

    await deliver(accountOrderId);
    await deliver(guestOrderId);
  });

  afterAll(async () => {
    await prisma.order.deleteMany({ where: { id: { in: [accountOrderId, guestOrderId] } } });
    await prisma.user.deleteMany({ where: { email: buyerEmail } });
    await prisma.product.deleteMany({ where: { slug } });
    await restoreAutoConfirm();
    await app.close();
  });

  it("records when an order was delivered", async () => {
    const order = await prisma.order.findUniqueOrThrow({ where: { id: accountOrderId } });

    expect(order.deliveredAt).toBeInstanceOf(Date);
    expect(order.reviewReminderSentAt).toBeNull();
  });

  it("waits until the order has been delivered for the set number of days", async () => {
    const send = vi.spyOn(app.get(EmailService), "send");
    try {
      await reminders.sendDue(new Date());

      expect(remindersSent(send).filter((email) => email.to === buyerEmail)).toEqual([]);
    } finally {
      send.mockRestore();
    }
  });

  it("then asks the account customer -- once -- and never a guest", async () => {
    const fourDaysAgo = new Date(Date.now() - 4 * 24 * 60 * 60 * 1000);
    await prisma.order.updateMany({
      where: { id: { in: [accountOrderId, guestOrderId] } },
      data: { deliveredAt: fourDaysAgo },
    });
    const send = vi.spyOn(app.get(EmailService), "send");
    try {
      await reminders.sendDue(new Date());
      await reminders.sendDue(new Date());

      const mine = remindersSent(send).filter((email) => email.to === buyerEmail);
      expect(mine).toHaveLength(1);
      expect(mine[0]!.html).toContain(`/products/${slug}#reviews`);
      expect(remindersSent(send).filter((email) => email.to === guestEmail)).toEqual([]);
      const order = await prisma.order.findUniqueOrThrow({ where: { id: accountOrderId } });
      expect(order.reviewReminderSentAt).toBeInstanceOf(Date);
    } finally {
      send.mockRestore();
    }
  });
});
