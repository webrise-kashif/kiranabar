import { Injectable, Logger } from "@nestjs/common";
import { Cron, CronExpression } from "@nestjs/schedule";
import { AppConfigService } from "../config/app-config.service";
import { EmailService } from "../email/email.service";
import { PrismaService } from "../prisma/prisma.service";
import { EmailWordingService } from "../settings/email-wording.service";
import { StoreContactService } from "../settings/store-contact.service";
import { reviewReminderEmail } from "./review-reminder-email";

/** Orders handled per run; anything more waits for the next run. */
const BATCH = 50;
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * A few days after an account customer's order is delivered, emails them a
 * link to review each product they haven't reviewed yet (guests can't
 * review, so they're never asked). Runs hourly.
 *
 * Each order is claimed (reviewReminderSentAt set, guarded on it still
 * being null) before anything is sent, so it's reminded at most once even
 * with several API instances running; if sending fails, the claim is
 * undone and the next run tries again.
 */
@Injectable()
export class ReviewRemindersService {
  private readonly logger = new Logger(ReviewRemindersService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly email: EmailService,
    private readonly config: AppConfigService,
    private readonly wording: EmailWordingService,
    private readonly storeContact: StoreContactService,
  ) {}

  @Cron(CronExpression.EVERY_HOUR)
  async sendDueNow(): Promise<void> {
    const sent = await this.sendDue(new Date());
    if (sent > 0) this.logger.log(`Sent ${sent} review reminder(s).`);
  }

  /** Sends the reminders due at `now`; returns how many emails went out. */
  async sendDue(now: Date): Promise<number> {
    const deliveredBy = new Date(now.getTime() - this.config.reviewReminderDays * DAY_MS);
    const orders = await this.prisma.order.findMany({
      where: {
        status: "DELIVERED",
        userId: { not: null },
        reviewReminderSentAt: null,
        deliveredAt: { lte: deliveredBy },
      },
      select: {
        id: true,
        userId: true,
        email: true,
        shippingRecipientName: true,
        items: { select: { productId: true } },
      },
      orderBy: { deliveredAt: "asc" },
      take: BATCH,
    });

    let sent = 0;
    for (const order of orders) {
      const claimed = await this.prisma.order.updateMany({
        where: { id: order.id, reviewReminderSentAt: null },
        data: { reviewReminderSentAt: now },
      });
      if (claimed.count === 0) continue;

      const productIds = [...new Set(order.items.map((item) => item.productId))];
      const [products, reviewed] = await Promise.all([
        this.prisma.product.findMany({
          where: { id: { in: productIds }, status: "ACTIVE" },
          select: { id: true, name: true, slug: true },
        }),
        this.prisma.review.findMany({
          where: { userId: order.userId!, productId: { in: productIds } },
          select: { productId: true },
        }),
      ]);
      const done = new Set(reviewed.map((review) => review.productId));
      const toReview = products.filter((product) => !done.has(product.id));
      // Nothing left to ask about: the order stays marked, with no email.
      if (toReview.length === 0) continue;

      try {
        await this.email.send(
          reviewReminderEmail({
            contact: await this.storeContact.get(),
            orderId: order.id,
            email: order.email,
            name: order.shippingRecipientName,
            products: toReview,
            storeUrl: this.config.storeUrl,
            wording: await this.wording.forKind("REVIEW_REMINDER"),
          }),
        );
        sent++;
      } catch (error) {
        this.logger.error(
          `Couldn't send the review reminder for order ${order.id}: ${String(error)}`,
        );
        await this.prisma.order.updateMany({
          where: { id: order.id },
          data: { reviewReminderSentAt: null },
        });
      }
    }
    return sent;
  }
}
