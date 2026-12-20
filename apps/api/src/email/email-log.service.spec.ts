import { NotFoundException } from "@nestjs/common";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PrismaService } from "../prisma/prisma.service";
import { EmailLogService } from "./email-log.service";

const ROW = {
  id: "log-1",
  to: "ayesha@example.com",
  subject: "We've received your order #1A2B3C4D",
  kind: "ORDER_PLACED",
  orderId: "order-1",
  status: "SENT",
  error: null,
  html: "<p>Hi</p>",
  text: "Hi",
  createdAt: new Date("2026-12-20T10:00:00.000Z"),
};

describe("EmailLogService", () => {
  let prisma: {
    emailLog: {
      create: ReturnType<typeof vi.fn>;
      findMany: ReturnType<typeof vi.fn>;
      count: ReturnType<typeof vi.fn>;
      findUnique: ReturnType<typeof vi.fn>;
    };
  };
  let service: EmailLogService;

  beforeEach(() => {
    prisma = {
      emailLog: {
        create: vi.fn().mockResolvedValue(ROW),
        findMany: vi.fn().mockResolvedValue([]),
        count: vi.fn().mockResolvedValue(0),
        findUnique: vi.fn().mockResolvedValue(null),
      },
    };
    service = new EmailLogService(prisma as unknown as PrismaService);
  });

  it("records who it went to, what it was, for which order, and how it went", async () => {
    await service.record(
      {
        to: "orders@kiranabar.pk",
        subject: "New order",
        html: "<p>New</p>",
        text: "New",
        kind: "NEW_ORDER_TO_STORE",
        orderId: "order-1",
      },
      "FAILED",
      "Invalid login",
    );

    expect(prisma.emailLog.create).toHaveBeenCalledWith({
      data: {
        to: "orders@kiranabar.pk",
        subject: "New order",
        kind: "NEW_ORDER_TO_STORE",
        orderId: "order-1",
        status: "FAILED",
        error: "Invalid login",
        html: "<p>New</p>",
        text: "New",
      },
    });
  });

  it("hides a guest's private order link, which is never stored readable", async () => {
    await service.record(
      {
        to: "guest@example.com",
        subject: "We've received your order",
        html: '<a href="https://kiranabar.pk/orders/o1?token=9f3a1c">View</a>',
        text: "View your order: https://kiranabar.pk/orders/o1?token=9f3a1c&x=1",
      },
      "SENT",
    );

    const { data } = prisma.emailLog.create.mock.calls[0]![0] as {
      data: { html: string; text: string; kind: unknown; orderId: unknown; error: unknown };
    };
    expect(data.html).toBe('<a href="https://kiranabar.pk/orders/o1?token=[hidden]">View</a>');
    expect(data.text).toBe("View your order: https://kiranabar.pk/orders/o1?token=[hidden]&x=1");
    expect(data).toMatchObject({ kind: null, orderId: null, error: null });
  });

  it("lists emails newest first, a page at a time, without their bodies", async () => {
    prisma.emailLog.findMany.mockResolvedValue([ROW]);
    prisma.emailLog.count.mockResolvedValue(1);

    const page = await service.list({ page: 2, pageSize: 10 });

    expect(prisma.emailLog.findMany).toHaveBeenCalledWith({
      where: {},
      orderBy: { createdAt: "desc" },
      skip: 10,
      take: 10,
      omit: { html: true, text: true },
    });
    expect(page).toEqual({
      items: [
        {
          id: "log-1",
          to: "ayesha@example.com",
          subject: "We've received your order #1A2B3C4D",
          kind: "ORDER_PLACED",
          orderId: "order-1",
          status: "SENT",
          error: null,
          createdAt: "2026-12-20T10:00:00.000Z",
        },
      ],
      total: 1,
      page: 2,
      pageSize: 10,
    });
  });

  it("narrows to a result, or to one order's emails", async () => {
    await service.list({ page: 1, pageSize: 20, status: "FAILED", orderId: "order-1" });

    expect(prisma.emailLog.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { status: "FAILED", orderId: "order-1" } }),
    );
    expect(prisma.emailLog.count).toHaveBeenCalledWith({
      where: { status: "FAILED", orderId: "order-1" },
    });
  });

  it("gives one email in full, to preview", async () => {
    prisma.emailLog.findUnique.mockResolvedValue(ROW);

    await expect(service.get("log-1")).resolves.toMatchObject({
      id: "log-1",
      html: "<p>Hi</p>",
      text: "Hi",
    });
    prisma.emailLog.findUnique.mockResolvedValue(null);
    await expect(service.get("nope")).rejects.toBeInstanceOf(NotFoundException);
  });
});
