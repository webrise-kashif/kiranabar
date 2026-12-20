import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import type { PaginatedResult, PublicUser } from "@kiranabar/types";
import type { ListUsersQuery } from "@kiranabar/validation";
import { Prisma, type Role, type User } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { toPublicUser } from "./user.mapper";

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  /** Includes passwordHash -- for AuthModule's login/registration checks only. */
  async findByEmailWithPassword(email: string): Promise<User | null> {
    return this.prisma.user.findUnique({ where: { email } });
  }

  async createWithPassword(email: string, passwordHash: string): Promise<PublicUser> {
    const user = await this.prisma.user.create({
      data: { email, passwordHash },
      omit: { passwordHash: true },
    });

    return toPublicUser(user);
  }

  async findPublicById(id: string): Promise<PublicUser | null> {
    const user = await this.prisma.user.findUnique({
      where: { id },
      omit: { passwordHash: true },
    });

    return user ? toPublicUser(user) : null;
  }

  /**
   * The staff's list of accounts, newest first. `search` matches any part
   * of an email -- and, when it looks like a mobile number, any account
   * that has ordered with it (accounts don't hold phone numbers; orders
   * do). Numbers are compared by their last 10 digits, so "0300 1234567",
   * "+92 300 1234567" and "3001234567" all find "+923001234567".
   */
  async list(query: ListUsersQuery): Promise<PaginatedResult<PublicUser>> {
    const { page, pageSize, search, role } = query;
    const phone = search && /^[\d\s+()-]+$/.test(search) ? search.replace(/\D/g, "") : "";

    const where: Prisma.UserWhereInput = {
      ...(role ? { role } : {}),
      ...(search
        ? {
            OR: [
              { email: { contains: search, mode: "insensitive" as const } },
              ...(phone.length >= 10
                ? [{ orders: { some: { shippingPhone: { endsWith: phone.slice(-10) } } } }]
                : []),
            ],
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        omit: { passwordHash: true },
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.user.count({ where }),
    ]);

    return { items: items.map(toPublicUser), total, page, pageSize };
  }

  /**
   * A Super admin changes someone's role -- including back to CUSTOMER,
   * which removes their staff access (their account, orders and reviews
   * stay). Two rules keep someone able to manage roles: nobody changes their
   * own role, and the last Super admin can't be moved off it. The check and
   * the change run in one serializable transaction, so two Super admins
   * demoting each other at once can't both succeed.
   */
  async updateRole(actorId: string, id: string, role: Role): Promise<PublicUser> {
    if (actorId === id) {
      throw new ConflictException("You can't change your own role — ask another Super admin.");
    }

    try {
      const user = await this.prisma.$transaction(
        async (tx) => {
          const target = await tx.user.findUnique({
            where: { id },
            select: { id: true, role: true },
          });
          if (!target) throw new NotFoundException("User not found");

          if (target.role === "SUPER_ADMIN" && role !== "SUPER_ADMIN") {
            const superAdmins = await tx.user.count({ where: { role: "SUPER_ADMIN" } });
            if (superAdmins <= 1) {
              throw new ConflictException(
                "Kiranabar needs at least one Super admin — make someone else a Super admin first.",
              );
            }
          }

          return tx.user.update({ where: { id }, data: { role }, omit: { passwordHash: true } });
        },
        { isolationLevel: "Serializable" },
      );
      return toPublicUser(user);
    } catch (error) {
      // P2034: Postgres refused one of two clashing serializable transactions.
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") {
        throw new ConflictException("Someone else just changed roles — reload and try again.");
      }
      throw error;
    }
  }
}
