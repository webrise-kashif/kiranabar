import { beforeEach, describe, expect, it, vi } from "vitest";
import { Prisma } from "@prisma/client";
import type { PrismaService } from "../prisma/prisma.service";
import { CollectionsService } from "./collections.service";

const DB_COLLECTION = {
  id: "cat-1",
  name: "Apparel",
  slug: "apparel",
  description: null,
  status: "ACTIVE" as const,
  parentId: null,
  createdAt: new Date("2026-01-01T00:00:00.000Z"),
  updatedAt: new Date("2026-01-01T00:00:00.000Z"),
};

function buildPrismaMock() {
  return {
    collection: {
      create: vi.fn(),
      findUnique: vi.fn(),
      findFirst: vi.fn(),
      findMany: vi.fn(),
      count: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
  };
}

describe("CollectionsService", () => {
  let prisma: ReturnType<typeof buildPrismaMock>;
  let service: CollectionsService;

  beforeEach(() => {
    prisma = buildPrismaMock();
    service = new CollectionsService(prisma as unknown as PrismaService);
  });

  describe("create", () => {
    it("creates a root collection when no parentId is given", async () => {
      prisma.collection.create.mockResolvedValue(DB_COLLECTION);

      const result = await service.create({ name: "Apparel", slug: "apparel", status: "DRAFT" });

      expect(prisma.collection.findUnique).not.toHaveBeenCalled();
      expect(result.slug).toBe("apparel");
    });

    it("validates the parent exists before creating a child", async () => {
      prisma.collection.findUnique.mockResolvedValue(null);

      await expect(
        service.create({ name: "Shirts", slug: "shirts", status: "DRAFT", parentId: "missing" }),
      ).rejects.toThrow("Collection not found");
      expect(prisma.collection.create).not.toHaveBeenCalled();
    });

    it("maps a unique constraint violation to a 409", async () => {
      prisma.collection.create.mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError("duplicate", {
          code: "P2002",
          clientVersion: "test",
        }),
      );

      await expect(
        service.create({ name: "Apparel", slug: "apparel", status: "DRAFT" }),
      ).rejects.toThrow("already exists");
    });
  });

  describe("findMany", () => {
    it("forces ACTIVE-only for non-staff regardless of a requested status", async () => {
      prisma.collection.findMany.mockResolvedValue([]);
      prisma.collection.count.mockResolvedValue(0);

      await service.findMany({ page: 1, pageSize: 20, status: "DRAFT" }, false);

      expect(prisma.collection.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: expect.objectContaining({ status: "ACTIVE" }) }),
      );
    });

    it("allows staff to see every status by default", async () => {
      prisma.collection.findMany.mockResolvedValue([]);
      prisma.collection.count.mockResolvedValue(0);

      await service.findMany({ page: 1, pageSize: 20 }, true);

      const call = prisma.collection.findMany.mock.calls[0]?.[0] as {
        where: Record<string, unknown>;
      };
      expect(call.where).not.toHaveProperty("status");
    });

    it("lets staff filter to a specific status", async () => {
      prisma.collection.findMany.mockResolvedValue([]);
      prisma.collection.count.mockResolvedValue(0);

      await service.findMany({ page: 1, pageSize: 20, status: "DRAFT" }, true);

      expect(prisma.collection.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: expect.objectContaining({ status: "DRAFT" }) }),
      );
    });
  });

  describe("findOne", () => {
    it("returns 404 for a DRAFT collection when the caller is not staff", async () => {
      prisma.collection.findFirst.mockResolvedValue({
        ...DB_COLLECTION,
        status: "DRAFT",
        children: [],
      });

      await expect(service.findOne("apparel", false)).rejects.toThrow("Collection not found");
    });

    it("filters non-ACTIVE children for a non-staff caller", async () => {
      prisma.collection.findFirst.mockResolvedValue({
        ...DB_COLLECTION,
        children: [
          { ...DB_COLLECTION, id: "child-active", status: "ACTIVE" },
          { ...DB_COLLECTION, id: "child-draft", status: "DRAFT" },
        ],
      });

      const result = await service.findOne("apparel", false);

      expect(result.children.map((c) => c.id)).toEqual(["child-active"]);
    });
  });

  describe("update", () => {
    it("rejects setting a collection as its own parent", async () => {
      prisma.collection.findUnique.mockResolvedValue({ id: "cat-1" });

      await expect(service.update("cat-1", { parentId: "cat-1" })).rejects.toThrow(
        "cannot be its own parent",
      );
    });

    it("throws 404 for a missing collection", async () => {
      prisma.collection.findUnique.mockResolvedValue(null);

      await expect(service.update("missing", { name: "New name" })).rejects.toThrow(
        "Collection not found",
      );
    });
  });

  describe("archive", () => {
    it("sets status to ARCHIVED rather than deleting the row", async () => {
      prisma.collection.findUnique.mockResolvedValue({ id: "cat-1" });
      prisma.collection.update.mockResolvedValue({ ...DB_COLLECTION, status: "ARCHIVED" });

      const result = await service.archive("cat-1");

      expect(prisma.collection.update).toHaveBeenCalledWith({
        where: { id: "cat-1" },
        data: { status: "ARCHIVED" },
      });
      expect(result.status).toBe("ARCHIVED");
    });
  });

  describe("remove", () => {
    it("throws 404 for a missing collection", async () => {
      prisma.collection.findUnique.mockResolvedValue(null);

      await expect(service.remove("missing")).rejects.toThrow("Collection not found");
      expect(prisma.collection.delete).not.toHaveBeenCalled();
    });

    it("rejects deleting a collection that isn't archived", async () => {
      prisma.collection.findUnique.mockResolvedValue({ status: "ACTIVE" });

      await expect(service.remove("cat-1")).rejects.toThrow(
        "Collection must be archived before it can be deleted",
      );
      expect(prisma.collection.delete).not.toHaveBeenCalled();
    });

    it("deletes an archived collection", async () => {
      prisma.collection.findUnique.mockResolvedValue({ status: "ARCHIVED" });
      prisma.collection.delete.mockResolvedValue(DB_COLLECTION);

      await service.remove("cat-1");

      expect(prisma.collection.delete).toHaveBeenCalledWith({ where: { id: "cat-1" } });
    });

    it("maps a restrict violation (existing child collections) to a 409", async () => {
      prisma.collection.findUnique.mockResolvedValue({ status: "ARCHIVED" });
      prisma.collection.delete.mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError("restricted", {
          code: "P2003",
          clientVersion: "test",
        }),
      );

      await expect(service.remove("cat-1")).rejects.toThrow("child collections");
    });
  });
});
