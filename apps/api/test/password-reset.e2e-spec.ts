import { VersioningType, type INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import cookieParser from "cookie-parser";
import { ZodValidationPipe } from "nestjs-zod";
import request from "supertest";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { AppModule } from "../src/app.module";
import { PasswordResetService } from "../src/auth/password-reset.service";
import { HttpExceptionFilter } from "../src/common/filters/http-exception.filter";
import { ResponseEnvelopeInterceptor } from "../src/common/interceptors/response-envelope.interceptor";
import { AppConfigService } from "../src/config/app-config.service";
import { EmailService, type EmailMessage } from "../src/email/email.service";
import { PrismaService } from "../src/prisma/prisma.service";

// Requires a reachable PostgreSQL with all migrations applied (see
// test/auth.e2e-spec.ts). The emailed link is read from EmailService.send,
// since the email log hides the token.
describe("Forgot password (e2e)", () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let config: AppConfigService;

  const RUN_ID = Date.now();
  const emailOf = (name: string) => `reset-spec-${name}-${RUN_ID}@example.com`;
  const OLD_PASSWORD = "old password 1234";
  const NEW_PASSWORD = "new password 5678";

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
    config = app.get(AppConfigService);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    const where = { to: { startsWith: "reset-spec-" } };
    await prisma.emailLog.deleteMany({ where });
    await prisma.user.deleteMany({ where: { email: { startsWith: "reset-spec-" } } });
    await app.close();
  });

  const http = () => request(app.getHttpServer());

  async function register(email: string) {
    const res = await http()
      .post("/api/v1/auth/register")
      .send({ email, password: OLD_PASSWORD })
      .expect(201);
    return res;
  }

  /** Asks for a link and returns the email sent (if any). */
  async function forgot(email: string): Promise<EmailMessage | undefined> {
    const send = vi.spyOn(app.get(EmailService), "send");
    await http().post("/api/v1/auth/forgot-password").send({ email }).expect(200);
    const sent = send.mock.calls.map(([message]) => message).find((m) => m.to === email);
    send.mockRestore();
    return sent;
  }

  function tokenFrom(message: EmailMessage | undefined): string {
    const match = message?.text.match(/reset-password\?token=([0-9a-f]+)/);
    if (!match?.[1]) throw new Error("No reset link in the email");
    return match[1];
  }

  const reset = (token: string, password = NEW_PASSWORD) =>
    http().post("/api/v1/auth/reset-password").send({ token, password });

  const login = (email: string, password: string) =>
    http().post("/api/v1/auth/login").send({ email, password });

  it("emails a reset link to an account, answering only that it's done", async () => {
    const email = emailOf("link");
    await register(email);

    const send = vi.spyOn(app.get(EmailService), "send");
    const res = await http().post("/api/v1/auth/forgot-password").send({ email }).expect(200);

    expect(res.body).toEqual({ data: { success: true } });
    const message = send.mock.calls[0]?.[0];
    expect(message).toMatchObject({ to: email, kind: "PASSWORD_RESET" });
    expect(message?.text).toContain(`${config.storeUrl}/reset-password?token=`);
  });

  it("answers the same for an email with no account, and sends nothing", async () => {
    const send = vi.spyOn(app.get(EmailService), "send");
    const res = await http()
      .post("/api/v1/auth/forgot-password")
      .send({ email: emailOf("nobody") })
      .expect(200);

    expect(res.body).toEqual({ data: { success: true } });
    expect(send).not.toHaveBeenCalled();
  });

  it("rejects something that isn't an email", async () => {
    const res = await http()
      .post("/api/v1/auth/forgot-password")
      .send({ email: "nope" })
      .expect(400);

    expect(res.body.error.code).toBeDefined();
  });

  it("sets the new password: the old one stops working, the new one signs in", async () => {
    const email = emailOf("change");
    await register(email);
    const token = tokenFrom(await forgot(email));

    const res = await reset(token).expect(200);

    expect(res.body).toEqual({ data: { success: true } });
    await login(email, OLD_PASSWORD).expect(401);
    await login(email, NEW_PASSWORD).expect(200);
  });

  it("works once: the same link can't set a password again", async () => {
    const email = emailOf("once");
    await register(email);
    const token = tokenFrom(await forgot(email));
    await reset(token).expect(200);

    const res = await reset(token, "another password 9").expect(400);

    expect(res.body.error.message).toBe(
      "This reset link has expired or was already used. Ask for a new one.",
    );
    await login(email, NEW_PASSWORD).expect(200);
  });

  it("rejects an unknown link", async () => {
    await reset("f".repeat(64)).expect(400);
  });

  it("expires after an hour", async () => {
    const email = emailOf("expired");
    await register(email);
    const token = tokenFrom(await forgot(email));
    const user = await prisma.user.findUniqueOrThrow({ where: { email } });
    await prisma.passwordResetToken.updateMany({
      where: { userId: user.id },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });

    await reset(token).expect(400);
    await login(email, OLD_PASSWORD).expect(200);
  });

  it("checks the new password like registering does", async () => {
    const email = emailOf("short");
    await register(email);
    const token = tokenFrom(await forgot(email));

    await reset(token, "short").expect(400);
    // The link still works after a rejected password.
    await reset(token).expect(200);
  });

  it("signs the account out everywhere", async () => {
    const email = emailOf("sessions");
    const registered = await register(email);
    const cookies = registered.headers["set-cookie"] as unknown as string[];
    const refreshCookie = cookies.find((cookie) => cookie.startsWith("refresh_token="));
    expect(refreshCookie).toBeDefined();

    await reset(tokenFrom(await forgot(email))).expect(200);

    await http()
      .post("/api/v1/auth/refresh")
      .set("Cookie", (refreshCookie ?? "").split(";")[0] ?? "")
      .send({})
      .expect(401);
  });

  it("using one link closes the account's other open links", async () => {
    const email = emailOf("others");
    await register(email);
    const first = tokenFrom(await forgot(email));
    // Past the wait between emails (see the next test).
    await prisma.passwordResetToken.updateMany({
      where: { user: { email } },
      data: { createdAt: new Date(Date.now() - 10 * 60_000) },
    });
    const second = tokenFrom(await forgot(email));

    await reset(second).expect(200);

    await reset(first, "third password 123").expect(400);
  });

  it("sends at most one email every few minutes to the same account", async () => {
    const email = emailOf("throttle");
    await register(email);

    expect(await forgot(email)).toBeDefined();
    expect(await forgot(email)).toBeUndefined();
  });

  it("sends staff to the admin to choose their new password", async () => {
    const email = emailOf("staff");
    await register(email);
    await prisma.user.update({ where: { email }, data: { role: "ADMIN" } });

    const message = await forgot(email);

    expect(message?.text).toContain(`${config.adminUrl}/reset-password?token=`);
    expect(message?.text).not.toContain(config.storeUrl + "/reset-password");
  });

  it("keeps the link out of the admin's email log", async () => {
    const email = emailOf("log");
    await register(email);
    const token = tokenFrom(await forgot(email));

    const logged = await prisma.emailLog.findFirstOrThrow({ where: { to: email } });

    expect(logged.kind).toBe("PASSWORD_RESET");
    expect(logged.html).not.toContain(token);
    expect(logged.text).not.toContain(token);
  });

  it("lets only one of two simultaneous uses of a link through", async () => {
    const email = emailOf("race");
    await register(email);
    const token = tokenFrom(await forgot(email));
    const service = app.get(PasswordResetService);

    const results = await Promise.allSettled([
      service.reset(token, "racer password one"),
      service.reset(token, "racer password two"),
    ]);

    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
  });
});
