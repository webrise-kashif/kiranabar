import { BadRequestException, NotFoundException } from "@nestjs/common";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PrismaService } from "../prisma/prisma.service";
import { SlidesService } from "./slides.service";

const NOW = new Date("2026-12-15T12:00:00.000Z");

function row(overrides: Record<string, unknown> = {}) {
  return {
    id: "s1",
    imageUrl: "https://cdn.example.com/s1.jpg",
    mobileImageUrl: null,
    heading: null,
    text: null,
    buttonLabel: null,
    buttonUrl: null,
    position: 0,
    isActive: true,
    startsAt: null,
    endsAt: null,
    createdAt: new Date("2026-12-01T00:00:00.000Z"),
    updatedAt: new Date("2026-12-01T00:00:00.000Z"),
    ...overrides,
  };
}

function buildPrismaMock() {
  const mock = {
    slide: {
      findMany: vi.fn().mockResolvedValue([]),
      findUnique: vi.fn(),
      aggregate: vi.fn().mockResolvedValue({ _max: { position: null } }),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
    $transaction: vi.fn(),
  };
  mock.$transaction.mockImplementation((work: (tx: typeof mock) => unknown) => work(mock));
  return mock;
}

describe("SlidesService", () => {
  let prisma: ReturnType<typeof buildPrismaMock>;
  let service: SlidesService;

  beforeEach(() => {
    prisma = buildPrismaMock();
    service = new SlidesService(prisma as unknown as PrismaService);
  });

  describe("listLive", () => {
    it("asks only for switched-on slides whose dates include now, in display order", async () => {
      prisma.slide.findMany.mockResolvedValue([row()]);

      const slides = await service.listLive(NOW);

      expect(slides.map((slide) => slide.id)).toEqual(["s1"]);
      expect(prisma.slide.findMany).toHaveBeenCalledWith({
        where: {
          isActive: true,
          AND: [
            { OR: [{ startsAt: null }, { startsAt: { lte: NOW } }] },
            { OR: [{ endsAt: null }, { endsAt: { gt: NOW } }] },
          ],
        },
        orderBy: [{ position: "asc" }, { createdAt: "asc" }],
      });
    });
  });

  it("returns slides as API objects with ISO dates", async () => {
    prisma.slide.findUnique.mockResolvedValue(
      row({ startsAt: new Date("2026-12-20T00:00:00.000Z") }),
    );

    await expect(service.findOne("s1")).resolves.toMatchObject({
      id: "s1",
      startsAt: "2026-12-20T00:00:00.000Z",
      endsAt: null,
      createdAt: "2026-12-01T00:00:00.000Z",
    });
  });

  it("404s a slide that doesn't exist", async () => {
    prisma.slide.findUnique.mockResolvedValue(null);

    await expect(service.findOne("nope")).rejects.toThrow(new NotFoundException("Slide not found"));
  });

  describe("create", () => {
    it("puts a new slide after the last one", async () => {
      prisma.slide.aggregate.mockResolvedValue({ _max: { position: 4 } });
      prisma.slide.create.mockResolvedValue(row({ position: 5 }));

      await service.create({ imageUrl: "https://cdn.example.com/a.jpg", isActive: true });

      expect(prisma.slide.create).toHaveBeenCalledWith({
        data: expect.objectContaining({ imageUrl: "https://cdn.example.com/a.jpg", position: 5 }),
      });
    });

    it("starts at position 0 when there are no slides", async () => {
      prisma.slide.create.mockResolvedValue(row());

      await service.create({ imageUrl: "https://cdn.example.com/a.jpg", isActive: true });

      expect(prisma.slide.create).toHaveBeenCalledWith({
        data: expect.objectContaining({ position: 0 }),
      });
    });
  });

  describe("update", () => {
    it("rejects an end date before the stored start date", async () => {
      prisma.slide.findUnique.mockResolvedValue(
        row({ startsAt: new Date("2026-12-20T00:00:00.000Z") }),
      );

      await expect(service.update("s1", { endsAt: "2026-12-18T00:00:00.000Z" })).rejects.toThrow(
        BadRequestException,
      );
      expect(prisma.slide.update).not.toHaveBeenCalled();
    });

    it("rejects clearing the link of a slide that keeps its button label", async () => {
      prisma.slide.findUnique.mockResolvedValue(
        row({ buttonLabel: "Shop", buttonUrl: "/products" }),
      );

      await expect(service.update("s1", { buttonUrl: null })).rejects.toThrow(
        /both a label and a link/,
      );
    });

    it("saves a valid change", async () => {
      prisma.slide.findUnique.mockResolvedValue(row());
      prisma.slide.update.mockResolvedValue(row({ heading: "New" }));

      await expect(service.update("s1", { heading: "New" })).resolves.toMatchObject({
        heading: "New",
      });
      expect(prisma.slide.update).toHaveBeenCalledWith({
        where: { id: "s1" },
        data: { heading: "New" },
      });
    });

    it("404s a slide that doesn't exist", async () => {
      prisma.slide.findUnique.mockResolvedValue(null);

      await expect(service.update("nope", { heading: "New" })).rejects.toThrow(NotFoundException);
    });
  });

  describe("reorder", () => {
    it("gives each slide its index in the new order", async () => {
      prisma.slide.findMany
        .mockResolvedValueOnce([{ id: "a" }, { id: "b" }, { id: "c" }])
        .mockResolvedValueOnce([]);

      await service.reorder(["c", "a", "b"]);

      expect(prisma.slide.update.mock.calls.map(([args]) => [args.where.id, args.data])).toEqual([
        ["c", { position: 0 }],
        ["a", { position: 1 }],
        ["b", { position: 2 }],
      ]);
    });

    it.each([
      ["leaves a slide out", ["a", "b"]],
      ["names a slide that doesn't exist", ["a", "b", "c", "x"]],
    ])("rejects an order that %s", async (_case, ids) => {
      prisma.slide.findMany.mockResolvedValueOnce([{ id: "a" }, { id: "b" }, { id: "c" }]);

      await expect(service.reorder(ids)).rejects.toThrow(
        new BadRequestException("The new order must list every slide exactly once"),
      );
      expect(prisma.slide.update).not.toHaveBeenCalled();
    });
  });

  it("deletes a slide, 404ing one that doesn't exist", async () => {
    prisma.slide.findUnique.mockResolvedValueOnce(row()).mockResolvedValueOnce(null);

    await service.remove("s1");
    expect(prisma.slide.delete).toHaveBeenCalledWith({ where: { id: "s1" } });

    await expect(service.remove("nope")).rejects.toThrow(NotFoundException);
  });
});
