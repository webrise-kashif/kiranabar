import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import type {
  Collection,
  CollectionStatus,
  CollectionWithChildren,
  PaginatedResult,
} from "@kiranabar/types";
import type {
  CollectionQuery,
  CreateCollectionInput,
  UpdateCollectionInput,
} from "@kiranabar/validation";
import { Prisma } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { toCollection, toCollectionWithChildren } from "./collection.mapper";

@Injectable()
export class CollectionsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(input: CreateCollectionInput): Promise<Collection> {
    if (input.parentId) {
      await this.assertExists(input.parentId);
    }

    try {
      const collection = await this.prisma.collection.create({ data: input });
      return toCollection(collection);
    } catch (error) {
      this.rethrowWriteError(error);
    }
  }

  async findMany(
    query: CollectionQuery,
    includeAllStatuses: boolean,
  ): Promise<PaginatedResult<Collection>> {
    const { page, pageSize, parentId } = query;
    const statusFilter: CollectionStatus | undefined = includeAllStatuses ? query.status : "ACTIVE";

    const where: Prisma.CollectionWhereInput = {
      ...(parentId ? { parentId } : {}),
      ...(statusFilter ? { status: statusFilter } : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.collection.findMany({
        where,
        orderBy: { name: "asc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.collection.count({ where }),
    ]);

    return { items: items.map(toCollection), total, page, pageSize };
  }

  async findOne(idOrSlug: string, includeAllStatuses: boolean): Promise<CollectionWithChildren> {
    const collection = await this.prisma.collection.findFirst({
      where: { OR: [{ id: idOrSlug }, { slug: idOrSlug }] },
      include: { children: true },
    });

    if (!collection || (!includeAllStatuses && collection.status !== "ACTIVE")) {
      throw new NotFoundException("Collection not found");
    }

    const visibleChildren = includeAllStatuses
      ? collection.children
      : collection.children.filter((child) => child.status === "ACTIVE");

    return toCollectionWithChildren({ ...collection, children: visibleChildren });
  }

  async update(id: string, input: UpdateCollectionInput): Promise<Collection> {
    await this.assertExists(id);

    if (input.parentId) {
      if (input.parentId === id) {
        throw new ConflictException("A collection cannot be its own parent");
      }
      await this.assertExists(input.parentId);
    }

    try {
      const collection = await this.prisma.collection.update({ where: { id }, data: input });
      return toCollection(collection);
    } catch (error) {
      this.rethrowWriteError(error);
    }
  }

  /** Soft delete: sets status to ARCHIVED rather than removing the row -- see docs/database.md. */
  async archive(id: string): Promise<Collection> {
    await this.assertExists(id);
    const collection = await this.prisma.collection.update({
      where: { id },
      data: { status: "ARCHIVED" },
    });
    return toCollection(collection);
  }

  /**
   * Hard delete: only ever allowed once a collection is already archived, and
   * still blocked by the DB if it has child collections (`Collection.parent` is
   * `onDelete: Restrict` -- see schema.prisma). Products referencing it have
   * their collectionId set to null.
   */
  async remove(id: string): Promise<void> {
    const existing = await this.prisma.collection.findUnique({
      where: { id },
      select: { status: true },
    });

    if (!existing) {
      throw new NotFoundException("Collection not found");
    }

    if (existing.status !== "ARCHIVED") {
      throw new ConflictException("Collection must be archived before it can be deleted");
    }

    try {
      await this.prisma.collection.delete({ where: { id } });
    } catch (error) {
      this.rethrowDeleteError(error);
    }
  }

  /** Used by other modules (e.g. Products) to validate a collectionId reference without reaching into Prisma directly. */
  async exists(id: string): Promise<boolean> {
    const collection = await this.prisma.collection.findUnique({
      where: { id },
      select: { id: true },
    });
    return !!collection;
  }

  private async assertExists(id: string): Promise<void> {
    if (!(await this.exists(id))) {
      throw new NotFoundException("Collection not found");
    }
  }

  private rethrowWriteError(error: unknown): never {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new ConflictException("A collection with this slug already exists");
    }
    throw error as Error;
  }

  private rethrowDeleteError(error: unknown): never {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003") {
      throw new ConflictException(
        "Collection cannot be deleted because it still has child collections",
      );
    }
    throw error as Error;
  }
}
