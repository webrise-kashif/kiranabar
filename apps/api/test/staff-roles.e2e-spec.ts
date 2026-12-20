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
import { UsersService } from "../src/users/users.service";

// A Super admin changes staff roles -- and removes staff access -- safely.
// Requires a migrated, seeded database.
describe("Staff roles (e2e)", () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let superCookies: string[];
  let superId: string;
  const RUN = Date.now();
  const staffEmail = `staff-roles-spec-${RUN}@example.com`;
  const extraSupers = [1, 2].map((n) => `staff-roles-spec-super${n}-${RUN}@example.com`);

  const api = () => request(app.getHttpServer());
  const cookiesOf = (res: request.Response): string[] => {
    const raw: unknown = res.headers["set-cookie"];
    return Array.isArray(raw) ? raw : typeof raw === "string" ? [raw] : [];
  };
  const register = async (email: string) => {
    const res = await api()
      .post("/api/v1/auth/register")
      .send({ email, password: "correct horse battery" })
      .expect(201);
    return { id: res.body.data.user.id as string, cookies: cookiesOf(res) };
  };
  const setRole = (id: string, role: string) =>
    api().patch(`/api/v1/users/${id}/role`).set("Cookie", superCookies).send({ role });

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

    const login = await api()
      .post("/api/v1/auth/login")
      .send({ email: "superadmin@example.com", password: "dev-password-123" })
      .expect(200);
    superCookies = cookiesOf(login);
    superId = login.body.data.user.id as string;
  });

  afterAll(async () => {
    // Whatever happened, the seeded Super admin stays one.
    await prisma.user.update({ where: { id: superId }, data: { role: "SUPER_ADMIN" } });
    await prisma.user.deleteMany({ where: { email: { in: [staffEmail, ...extraSupers] } } });
    await app.close();
  });

  it("won't let a Super admin change their own role", async () => {
    const res = await setRole(superId, "ADMIN").expect(409);

    expect(res.body.error.message).toBe(
      "You can't change your own role — ask another Super admin.",
    );
  });

  it("removes someone's staff access at once, keeping their account", async () => {
    const staff = await register(staffEmail);
    await setRole(staff.id, "ADMIN").expect(200);
    await api().get("/api/v1/users").set("Cookie", staff.cookies).expect(200);

    const removed = await setRole(staff.id, "CUSTOMER").expect(200);

    expect(removed.body.data).toMatchObject({ email: staffEmail, role: "CUSTOMER" });
    // Their very next request is a customer's: no waiting for a token to expire.
    await api().get("/api/v1/users").set("Cookie", staff.cookies).expect(403);
    await api().get("/api/v1/auth/me").set("Cookie", staff.cookies).expect(200);
  });

  it("lets only one of two Super admins demoted at the same moment go, keeping one", async () => {
    const [a, b] = await Promise.all(extraSupers.map(register));
    await prisma.user.updateMany({
      where: { id: { in: [a!.id, b!.id] } },
      data: { role: "SUPER_ADMIN" },
    });
    // Just these two, for now: demoting both would leave none.
    await prisma.user.update({ where: { id: superId }, data: { role: "ADMIN" } });

    const users = app.get(UsersService);
    const results = await Promise.allSettled([
      users.updateRole("someone-else", a!.id, "ADMIN"),
      users.updateRole("someone-else", b!.id, "ADMIN"),
    ]);

    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    expect(await prisma.user.count({ where: { role: "SUPER_ADMIN" } })).toBe(1);
  });
});
