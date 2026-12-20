import { ConflictException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PrismaService } from "../prisma/prisma.service";
import { UsersService } from "./users.service";

const DB_USER = {
  id: "user-1",
  email: "user@example.com",
  passwordHash: "stored-hash",
  role: "CUSTOMER" as const,
  createdAt: new Date("2026-01-01T00:00:00.000Z"),
  updatedAt: new Date("2026-01-01T00:00:00.000Z"),
};

function buildPrismaMock() {
  const prisma = {
    user: {
      findUnique: vi.fn(),
      create: vi.fn(),
      findMany: vi.fn(),
      count: vi.fn(),
      update: vi.fn(),
    },
    // Role changes run in a transaction; here it's the same mock.
    $transaction: vi.fn(),
  };
  prisma.$transaction.mockImplementation(async (cb: (tx: typeof prisma) => unknown) => cb(prisma));
  return prisma;
}

/** The Super admin making a change, in the role tests. */
const ACTOR = "super-1";

describe("UsersService", () => {
  let prisma: ReturnType<typeof buildPrismaMock>;
  let service: UsersService;

  beforeEach(() => {
    prisma = buildPrismaMock();
    service = new UsersService(prisma as unknown as PrismaService);
  });

  it("findByEmailWithPassword returns the full row, including passwordHash", async () => {
    prisma.user.findUnique.mockResolvedValue(DB_USER);

    const result = await service.findByEmailWithPassword("user@example.com");

    expect(result).toEqual(DB_USER);
    expect(prisma.user.findUnique).toHaveBeenCalledWith({ where: { email: "user@example.com" } });
  });

  it("createWithPassword never returns passwordHash", async () => {
    const { passwordHash: _passwordHash, ...withoutHash } = DB_USER;
    prisma.user.create.mockResolvedValue(withoutHash);

    const result = await service.createWithPassword("user@example.com", "some-hash");

    expect(prisma.user.create).toHaveBeenCalledWith({
      data: { email: "user@example.com", passwordHash: "some-hash" },
      omit: { passwordHash: true },
    });
    expect(result).not.toHaveProperty("passwordHash");
    expect(result).toEqual({
      id: "user-1",
      email: "user@example.com",
      role: "CUSTOMER",
      createdAt: "2026-01-01T00:00:00.000Z",
    });
  });

  it("findPublicById returns null when the user does not exist", async () => {
    prisma.user.findUnique.mockResolvedValue(null);

    await expect(service.findPublicById("missing")).resolves.toBeNull();
  });

  it("list paginates and never returns passwordHash", async () => {
    const { passwordHash: _passwordHash, ...withoutHash } = DB_USER;
    prisma.user.findMany.mockResolvedValue([withoutHash]);
    prisma.user.count.mockResolvedValue(1);

    const result = await service.list({ page: 2, pageSize: 10 });

    expect(prisma.user.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ skip: 10, take: 10, omit: { passwordHash: true } }),
    );
    expect(result).toEqual({
      items: [
        {
          id: "user-1",
          email: "user@example.com",
          role: "CUSTOMER",
          createdAt: "2026-01-01T00:00:00.000Z",
        },
      ],
      total: 1,
      page: 2,
      pageSize: 10,
    });
  });

  describe("list: searching and narrowing", () => {
    const whereOf = () =>
      (prisma.user.findMany.mock.calls[0]![0] as { where: Record<string, unknown> }).where;

    beforeEach(() => {
      prisma.user.findMany.mockResolvedValue([]);
      prisma.user.count.mockResolvedValue(0);
    });

    it("narrows to one role, counting the same accounts it lists", async () => {
      await service.list({ page: 1, pageSize: 20, role: "ADMIN" });

      expect(whereOf()).toEqual({ role: "ADMIN" });
      expect(prisma.user.count).toHaveBeenCalledWith({ where: { role: "ADMIN" } });
    });

    it("finds accounts by any part of their email, whatever the capitals", async () => {
      await service.list({ page: 1, pageSize: 20, search: "Ayesha" });

      expect(whereOf()).toEqual({
        OR: [{ email: { contains: "Ayesha", mode: "insensitive" } }],
      });
    });

    it.each(["0300 1234567", "+92 300 1234567", "03001234567", "3001234567"])(
      "also finds accounts that ordered with the mobile number %s, however it's written",
      async (search) => {
        await service.list({ page: 1, pageSize: 20, search });

        expect(whereOf()).toEqual({
          OR: [
            { email: { contains: search, mode: "insensitive" } },
            { orders: { some: { shippingPhone: { endsWith: "3001234567" } } } },
          ],
        });
      },
    );

    it("doesn't treat a few digits as a phone number", async () => {
      await service.list({ page: 1, pageSize: 20, search: "ali92" });

      expect(whereOf()).toEqual({ OR: [{ email: { contains: "ali92", mode: "insensitive" } }] });
    });
  });

  it("updateRole throws NotFoundException for a missing user", async () => {
    prisma.user.findUnique.mockResolvedValue(null);

    await expect(service.updateRole(ACTOR, "missing", "ADMIN")).rejects.toThrow("User not found");
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it("updateRole updates and returns the public shape", async () => {
    prisma.user.findUnique.mockResolvedValue({ id: "user-1", role: "CUSTOMER" });
    const { passwordHash: _passwordHash, ...withoutHash } = { ...DB_USER, role: "ADMIN" as const };
    prisma.user.update.mockResolvedValue(withoutHash);

    const result = await service.updateRole(ACTOR, "user-1", "ADMIN");

    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: "user-1" },
      data: { role: "ADMIN" },
      omit: { passwordHash: true },
    });
    expect(result.role).toBe("ADMIN");
  });

  describe("updateRole: safety", () => {
    it("won't let a Super admin change their own role", async () => {
      const attempt = service.updateRole(ACTOR, ACTOR, "ADMIN");

      await expect(attempt).rejects.toBeInstanceOf(ConflictException);
      await expect(attempt).rejects.toThrow(
        "You can't change your own role — ask another Super admin.",
      );
      expect(prisma.user.update).not.toHaveBeenCalled();
    });

    it("keeps at least one Super admin", async () => {
      prisma.user.findUnique.mockResolvedValue({ id: "user-2", role: "SUPER_ADMIN" });
      prisma.user.count.mockResolvedValue(1);

      const attempt = service.updateRole(ACTOR, "user-2", "ADMIN");

      await expect(attempt).rejects.toBeInstanceOf(ConflictException);
      await expect(attempt).rejects.toThrow(
        "Kiranabar needs at least one Super admin — make someone else a Super admin first.",
      );
      expect(prisma.user.count).toHaveBeenCalledWith({ where: { role: "SUPER_ADMIN" } });
      expect(prisma.user.update).not.toHaveBeenCalled();
    });

    it("lets a Super admin be changed while another remains", async () => {
      prisma.user.findUnique.mockResolvedValue({ id: "user-2", role: "SUPER_ADMIN" });
      prisma.user.count.mockResolvedValue(2);
      prisma.user.update.mockResolvedValue({ ...DB_USER, id: "user-2", role: "CUSTOMER" });

      await expect(service.updateRole(ACTOR, "user-2", "CUSTOMER")).resolves.toMatchObject({
        role: "CUSTOMER",
      });
    });

    it("checks and changes in one serializable transaction, so two demotions can't both pass", async () => {
      prisma.user.findUnique.mockResolvedValue({ id: "user-1", role: "CUSTOMER" });
      prisma.user.update.mockResolvedValue(DB_USER);

      await service.updateRole(ACTOR, "user-1", "ADMIN");

      expect(prisma.$transaction).toHaveBeenCalledWith(expect.any(Function), {
        isolationLevel: "Serializable",
      });
    });

    it("asks to try again when another role change got in at the same moment", async () => {
      prisma.$transaction.mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError("write conflict", {
          code: "P2034",
          clientVersion: "test",
        }),
      );

      const attempt = service.updateRole(ACTOR, "user-2", "ADMIN");

      await expect(attempt).rejects.toBeInstanceOf(ConflictException);
      await expect(attempt).rejects.toThrow(
        "Someone else just changed roles — reload and try again.",
      );
    });
  });
});
