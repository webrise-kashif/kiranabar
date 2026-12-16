-- Cash on delivery and guest checkout: payment is tracked apart from the
-- order's delivery status, PAID stops being a status, guests can order
-- without an account, and every order records its delivery fee and total.

-- CreateEnum
CREATE TYPE "PaymentMethod" AS ENUM ('CASH_ON_DELIVERY');

-- CreateEnum
CREATE TYPE "PaymentStatus" AS ENUM ('UNPAID', 'PAID');

-- AlterTable: new columns, with email/total filled in before they become required.
ALTER TABLE "orders" ADD COLUMN     "email" TEXT,
ADD COLUMN     "guest_access_token_hash" TEXT,
ADD COLUMN     "payment_method" "PaymentMethod" NOT NULL DEFAULT 'CASH_ON_DELIVERY',
ADD COLUMN     "payment_status" "PaymentStatus" NOT NULL DEFAULT 'UNPAID',
ADD COLUMN     "shipping_fee" DECIMAL(12,2) NOT NULL DEFAULT 0,
ADD COLUMN     "total" DECIMAL(12,2),
ALTER COLUMN "user_id" DROP NOT NULL,
ALTER COLUMN "shipping_postal_code" DROP NOT NULL;

-- Existing orders all belong to accounts and had no delivery fee.
UPDATE "orders" SET "email" = "users"."email" FROM "users" WHERE "users"."id" = "orders"."user_id";
UPDATE "orders" SET "total" = "subtotal";
-- Under the old flow an order was paid before it shipped.
UPDATE "orders" SET "payment_status" = 'PAID' WHERE "status" IN ('PAID', 'SHIPPED', 'DELIVERED');

ALTER TABLE "orders" ALTER COLUMN "email" SET NOT NULL,
ALTER COLUMN "total" SET NOT NULL;

-- AlterEnum: PAID becomes CONFIRMED (its payment is now in payment_status).
BEGIN;
CREATE TYPE "OrderStatus_new" AS ENUM ('PLACED', 'CONFIRMED', 'SHIPPED', 'DELIVERED', 'CANCELLED', 'RETURNED');
ALTER TABLE "public"."orders" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "orders" ALTER COLUMN "status" TYPE "OrderStatus_new" USING (
  CASE WHEN "status"::text = 'PAID' THEN 'CONFIRMED' ELSE "status"::text END
)::"OrderStatus_new";
ALTER TYPE "OrderStatus" RENAME TO "OrderStatus_old";
ALTER TYPE "OrderStatus_new" RENAME TO "OrderStatus";
DROP TYPE "public"."OrderStatus_old";
ALTER TABLE "orders" ALTER COLUMN "status" SET DEFAULT 'PLACED';
COMMIT;

-- CreateTable
CREATE TABLE "checkout_settings" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "shipping_fee" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "free_shipping_threshold" DECIMAL(12,2),
    "cash_on_delivery_limit" DECIMAL(12,2),
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "checkout_settings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "orders_guest_access_token_hash_key" ON "orders"("guest_access_token_hash");

-- CreateIndex
CREATE INDEX "orders_shipping_phone_idx" ON "orders"("shipping_phone");
