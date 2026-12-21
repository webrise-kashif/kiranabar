import { VersioningType, type INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import cookieParser from "cookie-parser";
import { ZodValidationPipe } from "nestjs-zod";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { AppModule } from "../src/app.module";
import { HttpExceptionFilter } from "../src/common/filters/http-exception.filter";
import { ResponseEnvelopeInterceptor } from "../src/common/interceptors/response-envelope.interceptor";
import { EmailService } from "../src/email/email.service";
import { PrismaService } from "../src/prisma/prisma.service";

// Cash on delivery, guest checkout, delivery settings and the admin's
// confirm/cancel/return flow. Changes the store-wide checkout settings, so
// e2e files run one at a time (vitest.config.e2e.ts), and restores them
// afterwards. Requires a migrated, seeded database.
describe("Checkout: cash on delivery and guests (e2e)", () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let adminCookies: string[];
  let customerCookies: string[];
  let savedSettings: unknown;

  const RUN_ID = Date.now();
  const slug = `checkout-spec-${RUN_ID}`;
  const guestEmail = `checkout-guest-${RUN_ID}@example.com`;
  // A phone number unique to this run, so history counts only see this run's orders.
  const phone = `+92333${String(RUN_ID).slice(-7)}`;
  let productId: string;

  const ADDRESS = {
    recipientName: "Ayesha Khan",
    // Typed the local way; stored as `phone`.
    phone: `0${phone.slice(3, 6)} ${phone.slice(6)}`,
    line1: "House 12, Street 4, Gulberg III",
    city: "Lahore",
    state: "Punjab",
  };

  const api = () => request(app.getHttpServer());

  function extractCookies(res: request.Response): string[] {
    const raw: unknown = res.headers["set-cookie"];
    return Array.isArray(raw) ? raw : typeof raw === "string" ? [raw] : [];
  }

  async function login(email: string, password: string): Promise<string[]> {
    const res = await api().post("/api/v1/auth/login").send({ email, password }).expect(200);
    return extractCookies(res);
  }

  async function setSettings(settings: Record<string, string | boolean | number | null>) {
    await api()
      .put("/api/v1/settings/checkout")
      .set("Cookie", adminCookies)
      .send(settings)
      .expect(200);
  }

  async function stock(): Promise<number> {
    const res = await api()
      .get(`/api/v1/products/${productId}/inventory`)
      .set("Cookie", adminCookies)
      .expect(200);
    return (res.body as { data: { quantityAvailable: number } }).data.quantityAvailable;
  }

  /** A fresh guest (its own cookie jar) with `quantity` of the product in its cart. */
  async function guestWithCart(quantity: number) {
    const guest = request.agent(app.getHttpServer());
    await guest.post("/api/v1/cart/items").send({ productId, quantity }).expect(201);
    return guest;
  }

  async function guestOrder(quantity = 1) {
    const guest = await guestWithCart(quantity);
    const res = await guest
      .post("/api/v1/orders/checkout")
      .send({ email: guestEmail, shippingAddress: ADDRESS })
      .expect(201);
    return res.body.data as { id: string; accessToken: string; status: string };
  }

  function moveTo(orderId: string, status: string) {
    return api()
      .patch(`/api/v1/orders/${orderId}/status`)
      .set("Cookie", adminCookies)
      .send({ status });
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

    adminCookies = await login("admin@example.com", "dev-password-123");
    customerCookies = await login("customer@example.com", "dev-password-123");

    const product = await api()
      .post("/api/v1/products")
      .set("Cookie", adminCookies)
      .send({
        name: `Checkout Spec ${RUN_ID}`,
        slug,
        sku: `CHECKOUT-SPEC-${RUN_ID}`,
        price: "1000.00",
        status: "ACTIVE",
        initialQuantity: 50,
      })
      .expect(201);
    productId = product.body.data.id as string;

    savedSettings = (await api().get("/api/v1/settings/checkout").expect(200)).body.data;
    await setSettings({
      shippingFee: "0",
      freeShippingThreshold: null,
      cashOnDeliveryLimit: null,
      autoConfirmTrusted: false,
      lowStockThreshold: 5,
    });
  });

  afterAll(async () => {
    if (savedSettings) {
      await api().put("/api/v1/settings/checkout").set("Cookie", adminCookies).send(savedSettings);
    }
    await prisma.order.deleteMany({ where: { items: { some: { productId } } } });
    await prisma.cart.deleteMany({ where: { user: { email: "customer@example.com" } } });
    await prisma.product.deleteMany({ where: { slug } });
    await app.close();
  });

  describe("checkout settings", () => {
    it("start at a Rs 300 flat rate, with no free-delivery amount or limit, confirming returning customers automatically", async () => {
      // A store that has never saved its settings (e.g. a fresh production database).
      await prisma.checkoutSettings.deleteMany();

      const res = await api().get("/api/v1/settings/checkout").expect(200);

      expect(res.body.data).toEqual({
        shippingFee: "300.00",
        freeShippingThreshold: null,
        cashOnDeliveryLimit: null,
        autoConfirmTrusted: true,
        lowStockThreshold: 5,
      });
      await setSettings({
        shippingFee: "0",
        freeShippingThreshold: null,
        cashOnDeliveryLimit: null,
        autoConfirmTrusted: false,
        lowStockThreshold: 5,
      });
    });

    it("are public to read", async () => {
      const res = await api().get("/api/v1/settings/checkout").expect(200);
      expect(res.body.data).toEqual({
        shippingFee: "0.00",
        freeShippingThreshold: null,
        cashOnDeliveryLimit: null,
        autoConfirmTrusted: false,
        lowStockThreshold: 5,
      });
    });

    it("can only be changed by staff", async () => {
      const body = { shippingFee: "100", freeShippingThreshold: null, cashOnDeliveryLimit: null };
      await api().put("/api/v1/settings/checkout").send(body).expect(401);
      await api()
        .put("/api/v1/settings/checkout")
        .set("Cookie", customerCookies)
        .send(body)
        .expect(403);
    });

    it("rejects an amount that isn't money", async () => {
      const res = await api()
        .put("/api/v1/settings/checkout")
        .set("Cookie", adminCookies)
        .send({
          shippingFee: "-5",
          freeShippingThreshold: null,
          cashOnDeliveryLimit: null,
          autoConfirmTrusted: false,
          lowStockThreshold: 5,
        })
        .expect(400);
      expect(res.body.error).toBeDefined();
    });

    it("saves and returns the new settings", async () => {
      const res = await api()
        .put("/api/v1/settings/checkout")
        .set("Cookie", adminCookies)
        .send({
          shippingFee: "250",
          freeShippingThreshold: "5000",
          cashOnDeliveryLimit: "",
          autoConfirmTrusted: false,
          lowStockThreshold: 5,
        })
        .expect(200);
      expect(res.body.data).toEqual({
        shippingFee: "250.00",
        freeShippingThreshold: "5000.00",
        cashOnDeliveryLimit: null,
        autoConfirmTrusted: false,
        lowStockThreshold: 5,
      });
    });
  });

  describe("delivery fee", () => {
    it("is added to the cart below the free-delivery threshold, and dropped at it", async () => {
      await setSettings({
        shippingFee: "250",
        freeShippingThreshold: "5000",
        cashOnDeliveryLimit: null,
        autoConfirmTrusted: false,
        lowStockThreshold: 5,
      });
      const guest = await guestWithCart(2);

      const below = await guest.get("/api/v1/cart").expect(200);
      expect(below.body.data).toMatchObject({
        subtotal: "2000.00",
        shippingFee: "250.00",
        total: "2250.00",
        freeShippingThreshold: "5000.00",
      });

      await guest.patch(`/api/v1/cart/items/${productId}`).send({ quantity: 5 }).expect(200);
      const atThreshold = await guest.get("/api/v1/cart").expect(200);
      expect(atThreshold.body.data).toMatchObject({
        subtotal: "5000.00",
        shippingFee: "0.00",
        total: "5000.00",
      });
    });

    it("is recorded on the order with the total", async () => {
      await setSettings({
        shippingFee: "250",
        freeShippingThreshold: "5000",
        cashOnDeliveryLimit: null,
        autoConfirmTrusted: false,
        lowStockThreshold: 5,
      });
      const guest = await guestWithCart(1);

      const res = await guest
        .post("/api/v1/orders/checkout")
        .send({ email: guestEmail, shippingAddress: ADDRESS })
        .expect(201);

      expect(res.body.data).toMatchObject({
        subtotal: "1000.00",
        shippingFee: "250.00",
        total: "1250.00",
      });
      await setSettings({
        shippingFee: "0",
        freeShippingThreshold: null,
        cashOnDeliveryLimit: null,
        autoConfirmTrusted: false,
        lowStockThreshold: 5,
      });
    });
  });

  describe("cash-on-delivery limit", () => {
    it("refuses an order whose total is over the limit, keeping the cart and stock", async () => {
      await setSettings({
        shippingFee: "0",
        freeShippingThreshold: null,
        cashOnDeliveryLimit: "1500",
        autoConfirmTrusted: false,
        lowStockThreshold: 5,
      });
      const guest = await guestWithCart(2);
      const before = await stock();

      const res = await guest
        .post("/api/v1/orders/checkout")
        .send({ email: guestEmail, shippingAddress: ADDRESS })
        .expect(400);

      expect(res.body.error.message).toBe(
        "Cash on delivery is available on orders up to Rs 1,500. Please remove some items.",
      );
      expect((await guest.get("/api/v1/cart").expect(200)).body.data.items).toHaveLength(1);
      expect(await stock()).toBe(before);
    });

    it("accepts an order at the limit", async () => {
      await setSettings({
        shippingFee: "0",
        freeShippingThreshold: null,
        cashOnDeliveryLimit: "1000",
        autoConfirmTrusted: false,
        lowStockThreshold: 5,
      });
      await guestOrder(1);
      await setSettings({
        shippingFee: "0",
        freeShippingThreshold: null,
        cashOnDeliveryLimit: null,
        autoConfirmTrusted: false,
        lowStockThreshold: 5,
      });
    });
  });

  describe("guest checkout", () => {
    it("needs something in the guest's cart", async () => {
      const res = await api()
        .post("/api/v1/orders/checkout")
        .send({ email: guestEmail, shippingAddress: ADDRESS })
        .expect(400);
      expect(res.body.error.message).toBe("Cart is empty");
    });

    it("needs an email from a guest", async () => {
      const guest = await guestWithCart(1);

      const res = await guest
        .post("/api/v1/orders/checkout")
        .send({ shippingAddress: ADDRESS })
        .expect(400);

      expect(res.body.error.message).toBe("Enter your email so we can send you order updates");
    });

    it("rejects an address outside Pakistan or without a mobile number", async () => {
      const guest = await guestWithCart(1);
      const { phone: _phone, ...noPhone } = ADDRESS;

      await guest
        .post("/api/v1/orders/checkout")
        .send({ email: guestEmail, shippingAddress: noPhone })
        .expect(400);
      await guest
        .post("/api/v1/orders/checkout")
        .send({ email: guestEmail, shippingAddress: { ...ADDRESS, country: "US" } })
        .expect(400);
    });

    let guestOrderId: string;
    let accessToken: string;

    it("places a cash-on-delivery order for a guest, returning a one-time access token", async () => {
      const guest = await guestWithCart(2);
      const before = await stock();

      const res = await guest
        .post("/api/v1/orders/checkout")
        .send({ email: ` ${guestEmail.toUpperCase()} `, shippingAddress: ADDRESS })
        .expect(201);

      const order = res.body.data;
      guestOrderId = order.id as string;
      accessToken = order.accessToken as string;
      expect(accessToken).toMatch(/^[0-9a-f]{64}$/);
      expect(order).toMatchObject({
        status: "PLACED",
        paymentMethod: "CASH_ON_DELIVERY",
        paymentStatus: "UNPAID",
        email: guestEmail,
        isGuest: true,
        subtotal: "2000.00",
        shippingFee: "0.00",
        total: "2000.00",
        shippingAddress: {
          recipientName: "Ayesha Khan",
          phone,
          city: "Lahore",
          state: "Punjab",
          postalCode: null,
          country: "PK",
        },
      });
      expect(await stock()).toBe(before - 2);
      expect((await guest.get("/api/v1/cart").expect(200)).body.data.items).toHaveLength(0);
    });

    it("records a billing address when it's different, and none when it's the same", async () => {
      const billing = {
        recipientName: "Khan Traders",
        line1: "Office 5, Blue Area",
        city: "Islamabad",
        state: "Islamabad Capital Territory",
        postalCode: "44000",
      };

      const different = await (
        await guestWithCart(1)
      )
        .post("/api/v1/orders/checkout")
        .send({ email: guestEmail, shippingAddress: ADDRESS, billingAddress: billing })
        .expect(201);
      expect(different.body.data.billingAddress).toEqual({
        ...billing,
        line2: null,
        country: "PK",
        phone: null,
      });

      const withPhone = await (
        await guestWithCart(1)
      )
        .post("/api/v1/orders/checkout")
        .send({
          email: guestEmail,
          shippingAddress: ADDRESS,
          billingAddress: { ...billing, phone: "0321 7654321" },
        })
        .expect(201);
      expect(withPhone.body.data.billingAddress.phone).toBe("+923217654321");

      const same = await (
        await guestWithCart(1)
      )
        .post("/api/v1/orders/checkout")
        .send({ email: guestEmail, shippingAddress: ADDRESS })
        .expect(201);
      expect(same.body.data.billingAddress).toBeNull();

      await (
        await guestWithCart(1)
      )
        .post("/api/v1/orders/checkout")
        .send({
          email: guestEmail,
          shippingAddress: ADDRESS,
          billingAddress: { ...billing, city: "" },
        })
        .expect(400);
    });

    it("emails the guest their private order link, and the store a heads-up to call them", async () => {
      const send = vi.spyOn(app.get(EmailService), "send");
      try {
        const order = await guestOrder(1);
        const reference = `#${order.id.replaceAll("-", "").slice(-8).toUpperCase()}`;

        await vi.waitFor(() => expect(send).toHaveBeenCalledTimes(2));
        const sent = send.mock.calls.map(([email]) => email);
        const message = sent.find((email) => email.to === guestEmail)!;
        expect(message, "the guest's confirmation").toBeDefined();
        expect(message.subject).toBe(`We've received your order ${reference}`);
        expect(message.html).toContain(`/orders/${order.id}?token=${order.accessToken}`);
        expect(message.text).toContain("Cash on delivery");

        // No ORDER_NOTIFICATION_EMAILS in the test environment: the store's own address.
        const staff = sent.find((email) => email.to === "kiranabarofficial@gmail.com")!;
        expect(staff, "the store's new-order email").toBeDefined();
        expect(staff.subject).toMatch(new RegExp(`^New order ${reference} — Rs `));
        expect(staff.replyTo).toBe(guestEmail);
        expect(staff.html).toContain(`/orders/${order.id}`);
        expect(staff.text).toContain(`Call to confirm: +92 ${phone.slice(3, 6)} ${phone.slice(6)}`);
      } finally {
        send.mockRestore();
      }
    });

    it("shows the guest's order only with its token", async () => {
      await api().get(`/api/v1/orders/${guestOrderId}`).expect(401);
      await api()
        .get(`/api/v1/orders/${guestOrderId}`)
        .query({ token: "0".repeat(64) })
        .expect(404);
      // Not someone else's account either.
      await api().get(`/api/v1/orders/${guestOrderId}`).set("Cookie", customerCookies).expect(404);

      const res = await api()
        .get(`/api/v1/orders/${guestOrderId}`)
        .query({ token: accessToken })
        .expect(200);
      expect(res.body.data.id).toBe(guestOrderId);
      expect(res.body.data.accessToken).toBeUndefined();
    });

    it("lets the guest cancel with the token, restoring stock", async () => {
      const before = await stock();
      await api()
        .patch(`/api/v1/orders/${guestOrderId}/cancel`)
        .query({ token: "0".repeat(64) })
        .expect(404);

      const res = await api()
        .patch(`/api/v1/orders/${guestOrderId}/cancel`)
        .query({ token: accessToken })
        .expect(200);

      expect(res.body.data.status).toBe("CANCELLED");
      expect(await stock()).toBe(before + 2);
    });
  });

  describe("tracking an order", () => {
    const track = (body: Record<string, unknown>) => api().post("/api/v1/orders/track").send(body);
    let reference: string;

    beforeAll(async () => {
      const order = await guestOrder(2);
      reference = `#${order.id.replaceAll("-", "").slice(-8).toUpperCase()}`;
    });

    it("shows an order's progress to anyone with its number and mobile number, and nothing personal", async () => {
      const res = await track({ reference, phone: `0${phone.slice(3)}` }).expect(200);

      expect(res.body.data).toEqual({
        reference,
        status: "PLACED",
        paymentMethod: "CASH_ON_DELIVERY",
        paymentStatus: "UNPAID",
        items: [{ productName: `Checkout Spec ${RUN_ID}`, variantAttributes: null, quantity: 2 }],
        total: expect.any(String),
        refundedTotal: "0.00",
        currency: "PKR",
        city: "Lahore",
        createdAt: expect.any(String),
        updatedAt: expect.any(String),
      });
    });

    it("accepts the order number however it's typed", async () => {
      await track({ reference: reference.slice(1).toLowerCase(), phone }).expect(200);
    });

    it("finds nothing unless both the number and the mobile match -- with the same answer either way", async () => {
      const wrongPhone = await track({ reference, phone: "0300 0000000" }).expect(404);
      const wrongNumber = await track({ reference: "#00000000", phone }).expect(404);

      expect(wrongPhone.body.error.message).toBe(
        "We couldn't find an order with that number and mobile number.",
      );
      expect(wrongNumber.body.error.message).toBe(wrongPhone.body.error.message);
    });

    it("rejects an order number or mobile number that can't be right", async () => {
      await track({ reference: "nope", phone }).expect(400);
      await track({ reference, phone: "12" }).expect(400);
    });
  });

  describe("signed-in checkout", () => {
    it("uses the account's email, ignoring any in the body, and gives no access token", async () => {
      await api()
        .post("/api/v1/cart/items")
        .set("Cookie", customerCookies)
        .send({ productId, quantity: 1 })
        .expect(201);

      const res = await api()
        .post("/api/v1/orders/checkout")
        .set("Cookie", customerCookies)
        .send({ email: "someone-else@example.com", shippingAddress: ADDRESS })
        .expect(201);

      expect(res.body.data).toMatchObject({ email: "customer@example.com", isGuest: false });
      expect(res.body.data.accessToken).toBeUndefined();
    });
  });

  describe("admin order flow", () => {
    it("confirms before shipping, and marks a cash-on-delivery order paid on delivery", async () => {
      const order = await guestOrder();

      await moveTo(order.id, "SHIPPED").expect(409);
      expect((await moveTo(order.id, "CONFIRMED").expect(200)).body.data.status).toBe("CONFIRMED");
      const shipped = await moveTo(order.id, "SHIPPED").expect(200);
      expect(shipped.body.data.paymentStatus).toBe("UNPAID");
      const delivered = await moveTo(order.id, "DELIVERED").expect(200);
      expect(delivered.body.data).toMatchObject({ status: "DELIVERED", paymentStatus: "PAID" });
      await moveTo(order.id, "RETURNED").expect(409);
    });

    it("emails the customer as their order is confirmed, shipped and delivered -- but not for a refused parcel", async () => {
      const send = vi.spyOn(app.get(EmailService), "send");
      try {
        const order = await guestOrder();
        const refused = await guestOrder();
        const reference = `#${order.id.replaceAll("-", "").slice(-8).toUpperCase()}`;
        // Only emails about these two orders: an earlier test's emails are sent
        // after its response, and can still be arriving now.
        const ours = () =>
          send.mock.calls
            .map(([email]) => email)
            .filter((email) => email.orderId === order.id || email.orderId === refused.id);
        // The placement emails (customer + store, for each order) aren't what this is about.
        await vi.waitFor(() => expect(ours()).toHaveLength(4));
        send.mockClear();

        for (const status of ["CONFIRMED", "SHIPPED", "DELIVERED"]) {
          await moveTo(order.id, status).expect(200);
        }
        for (const status of ["CONFIRMED", "SHIPPED", "RETURNED"]) {
          await moveTo(refused.id, status).expect(200);
        }

        await vi.waitFor(() => expect(ours()).toHaveLength(5));
        const sent = ours();
        expect(sent.every((email) => email.to === guestEmail)).toBe(true);
        expect(
          sent.filter((email) => email.subject.includes(reference)).map((email) => email.subject),
        ).toEqual([
          `Your order ${reference} is confirmed`,
          `Your order ${reference} is on its way`,
          `Your order ${reference} has been delivered`,
        ]);
        // The refused order: confirmed and shipped emails, but nothing for the return.
        expect(sent.filter((email) => !email.subject.includes(reference))).toHaveLength(2);
        // A guest is pointed to tracking -- their private link can't be resent.
        expect(sent[0]!.html).toContain(`/track-order?order=${encodeURIComponent(reference)}`);
      } finally {
        send.mockRestore();
      }
    });

    it("lets the customer cancel a confirmed order, but not a shipped one", async () => {
      const confirmed = await guestOrder();
      await moveTo(confirmed.id, "CONFIRMED").expect(200);
      await api()
        .patch(`/api/v1/orders/${confirmed.id}/cancel`)
        .query({ token: confirmed.accessToken })
        .expect(200);

      const shipped = await guestOrder();
      await moveTo(shipped.id, "CONFIRMED").expect(200);
      await moveTo(shipped.id, "SHIPPED").expect(200);
      const res = await api()
        .patch(`/api/v1/orders/${shipped.id}/cancel`)
        .query({ token: shipped.accessToken })
        .expect(403);
      expect(res.body.error.message).toBe("Only an order that hasn't shipped yet can be cancelled");
    });

    it("lets staff cancel an unconfirmed order (e.g. a fake one), restoring stock", async () => {
      const order = await guestOrder(3);
      const before = await stock();

      const res = await moveTo(order.id, "CANCELLED").expect(200);

      expect(res.body.data.status).toBe("CANCELLED");
      expect(await stock()).toBe(before + 3);
      await moveTo(order.id, "CONFIRMED").expect(409);
    });

    it("records a refused parcel as returned, restoring stock, and leaves it unpaid", async () => {
      const order = await guestOrder(2);
      await moveTo(order.id, "CONFIRMED").expect(200);
      await moveTo(order.id, "SHIPPED").expect(200);
      await moveTo(order.id, "CANCELLED").expect(409);
      const before = await stock();

      const res = await moveTo(order.id, "RETURNED").expect(200);

      expect(res.body.data).toMatchObject({ status: "RETURNED", paymentStatus: "UNPAID" });
      expect(await stock()).toBe(before + 2);
    });

    it("lists only the orders in a status", async () => {
      const order = await guestOrder();

      const placed = await api()
        .get("/api/v1/orders")
        .set("Cookie", adminCookies)
        .query({ status: "PLACED", pageSize: 100 })
        .expect(200);

      const statuses = new Set(placed.body.data.items.map((o: { status: string }) => o.status));
      expect([...statuses]).toEqual(["PLACED"]);
      expect(placed.body.data.items.map((o: { id: string }) => o.id)).toContain(order.id);
    });

    it("shows staff how the same phone number's other orders went", async () => {
      const order = await guestOrder();

      await api().get(`/api/v1/orders/${order.id}/customer-history`).expect(401);
      await api()
        .get(`/api/v1/orders/${order.id}/customer-history`)
        .set("Cookie", customerCookies)
        .expect(403);

      const res = await api()
        .get(`/api/v1/orders/${order.id}/customer-history`)
        .set("Cookie", adminCookies)
        .expect(200);

      // Every order in this file so far went to `phone`; this one isn't counted.
      const all = await prisma.order.findMany({ where: { shippingPhone: phone } });
      const others = all.filter((o) => o.id !== order.id);
      expect(res.body.data).toEqual({
        phone,
        orders: others.length,
        delivered: others.filter((o) => o.status === "DELIVERED").length,
        cancelled: others.filter((o) => o.status === "CANCELLED").length,
        returned: others.filter((o) => o.status === "RETURNED").length,
      });
      expect(res.body.data.returned).toBeGreaterThanOrEqual(1);
      expect(res.body.data.delivered).toBeGreaterThanOrEqual(1);
    });
  });
});
