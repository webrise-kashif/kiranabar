import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AppConfigService } from "../config/app-config.service";
import type { EmailService } from "../email/email.service";
import type { PrismaService } from "../prisma/prisma.service";
import { DEFAULT_EMAIL_WORDING } from "../settings/email-wording";
import type { EmailWordingService } from "../settings/email-wording.service";
import { DEFAULT_STORE_CONTACT } from "../email/store-details";
import type { StoreContactService } from "../settings/store-contact.service";
import { ReviewRemindersService } from "./review-reminders.service";

const NOW = new Date("2026-12-20T09:00:00.000Z");

function dueOrder(overrides: Record<string, unknown> = {}) {
  return {
    id: "01a1b2c3-0000-7000-8000-00001a2b3c4d",
    userId: "user-1",
    email: "ayesha@example.com",
    shippingRecipientName: "Ayesha Khan",
    items: [{ productId: "p1" }, { productId: "p2" }, { productId: "p1" }],
    ...overrides,
  };
}

describe("ReviewRemindersService", () => {
  let prisma: {
    order: { findMany: ReturnType<typeof vi.fn>; updateMany: ReturnType<typeof vi.fn> };
    product: { findMany: ReturnType<typeof vi.fn> };
    review: { findMany: ReturnType<typeof vi.fn> };
  };
  let email: { send: ReturnType<typeof vi.fn> };
  let wording: { forKind: ReturnType<typeof vi.fn> };
  let storeContact: { get: ReturnType<typeof vi.fn> };
  let service: ReviewRemindersService;

  beforeEach(() => {
    prisma = {
      order: {
        findMany: vi.fn().mockResolvedValue([dueOrder()]),
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
      product: {
        findMany: vi.fn().mockResolvedValue([
          { id: "p1", name: "Gold Bangle", slug: "gold-bangle" },
          { id: "p2", name: "Steel Shower Set", slug: "steel-shower-set" },
        ]),
      },
      review: { findMany: vi.fn().mockResolvedValue([]) },
    };
    email = { send: vi.fn().mockResolvedValue(undefined) };
    wording = { forKind: vi.fn().mockResolvedValue(DEFAULT_EMAIL_WORDING.REVIEW_REMINDER) };
    storeContact = { get: vi.fn().mockResolvedValue(DEFAULT_STORE_CONTACT) };
    service = new ReviewRemindersService(
      prisma as unknown as PrismaService,
      email as unknown as EmailService,
      { storeUrl: "https://kiranabar.pk", reviewReminderDays: 3 } as AppConfigService,
      wording as unknown as EmailWordingService,
      storeContact as unknown as StoreContactService,
    );
  });

  it("looks for account orders delivered at least the set number of days ago, not yet reminded", async () => {
    await service.sendDue(NOW);

    expect(prisma.order.findMany).toHaveBeenCalledWith({
      where: {
        status: "DELIVERED",
        userId: { not: null },
        reviewReminderSentAt: null,
        deliveredAt: { lte: new Date("2026-12-17T09:00:00.000Z") },
      },
      select: {
        id: true,
        userId: true,
        email: true,
        shippingRecipientName: true,
        items: { select: { productId: true } },
      },
      orderBy: { deliveredAt: "asc" },
      take: 50,
    });
  });

  it("claims each order before emailing, so it's only ever reminded once", async () => {
    const sent = await service.sendDue(NOW);

    expect(prisma.order.updateMany).toHaveBeenCalledWith({
      where: { id: dueOrder().id, reviewReminderSentAt: null },
      data: { reviewReminderSentAt: NOW },
    });
    expect(email.send).toHaveBeenCalledTimes(1);
    const [message] = email.send.mock.calls[0]! as [{ to: string; html: string }];
    expect(message.to).toBe("ayesha@example.com");
    expect(message.html).toContain("/products/gold-bangle#reviews");
    expect(sent).toBe(1);
  });

  it("skips an order another run already claimed", async () => {
    prisma.order.updateMany.mockResolvedValue({ count: 0 });

    expect(await service.sendDue(NOW)).toBe(0);
    expect(email.send).not.toHaveBeenCalled();
  });

  it("asks only about products still on sale that the customer hasn't reviewed", async () => {
    prisma.review.findMany.mockResolvedValue([{ productId: "p2" }]);

    await service.sendDue(NOW);

    expect(prisma.product.findMany).toHaveBeenCalledWith({
      where: { id: { in: ["p1", "p2"] }, status: "ACTIVE" },
      select: { id: true, name: true, slug: true },
    });
    expect(prisma.review.findMany).toHaveBeenCalledWith({
      where: { userId: "user-1", productId: { in: ["p1", "p2"] } },
      select: { productId: true },
    });
    const [message] = email.send.mock.calls[0]! as [{ html: string }];
    expect(message.html).toContain("/products/gold-bangle#reviews");
    expect(message.html).not.toContain("steel-shower-set");
  });

  it("sends nothing when there's nothing left to review, keeping the order marked", async () => {
    prisma.review.findMany.mockResolvedValue([{ productId: "p1" }, { productId: "p2" }]);

    expect(await service.sendDue(NOW)).toBe(0);
    expect(email.send).not.toHaveBeenCalled();
    expect(prisma.order.updateMany).toHaveBeenCalledTimes(1);
  });

  it("puts an order back to try again next time when the email can't be sent", async () => {
    email.send.mockRejectedValue(new Error("SMTP down"));

    expect(await service.sendDue(NOW)).toBe(0);
    expect(prisma.order.updateMany).toHaveBeenLastCalledWith({
      where: { id: dueOrder().id },
      data: { reviewReminderSentAt: null },
    });
  });

  it("words the reminder the way staff set it", async () => {
    wording.forKind.mockResolvedValue({
      subject: "Rate order {order}",
      heading: "Tell us, {name}",
      message: "Your opinion helps.",
    });

    await service.sendDue(NOW);

    expect(wording.forKind).toHaveBeenCalledWith("REVIEW_REMINDER");
    const [message] = email.send.mock.calls[0]! as [{ subject: string; html: string }];
    expect(message.subject).toBe("Rate order #1A2B3C4D");
    expect(message.html).toContain("Tell us, Ayesha Khan");
  });

  it("gives the store's saved contact details in the reminder", async () => {
    storeContact.get.mockResolvedValue({ ...DEFAULT_STORE_CONTACT, email: "hello@kiranabar.pk" });

    await service.sendDue(NOW);

    const [message] = email.send.mock.calls[0]! as [{ html: string }];
    expect(message.html).toContain("hello@kiranabar.pk");
  });
});
