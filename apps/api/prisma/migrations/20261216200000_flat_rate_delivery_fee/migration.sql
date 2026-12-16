-- Delivery starts as a Rs 300 flat rate until staff change it in the admin portal.
-- AlterTable
ALTER TABLE "checkout_settings" ALTER COLUMN "shipping_fee" SET DEFAULT 300;

