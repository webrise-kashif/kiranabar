-- The stock level at which staff are warned (dashboard, product badges, email).
-- AlterTable
ALTER TABLE "checkout_settings" ADD COLUMN     "low_stock_threshold" INTEGER NOT NULL DEFAULT 5;

