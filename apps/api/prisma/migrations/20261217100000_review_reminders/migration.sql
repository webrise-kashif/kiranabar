-- When an order was delivered, and whether its review reminder has gone out.
-- AlterTable
ALTER TABLE "orders" ADD COLUMN     "delivered_at" TIMESTAMP(3),
ADD COLUMN     "review_reminder_sent_at" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "orders_review_reminder_sent_at_delivered_at_idx" ON "orders"("review_reminder_sent_at", "delivered_at");


-- Orders delivered before this existed: their delivery time is their last
-- update, and they count as already reminded -- deploying this must not email
-- every past customer at once.
UPDATE "orders" SET "delivered_at" = "updated_at", "review_reminder_sent_at" = NOW()
WHERE "status" = 'DELIVERED';
