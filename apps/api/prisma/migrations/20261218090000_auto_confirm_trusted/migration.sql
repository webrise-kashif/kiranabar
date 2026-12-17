-- Returning customers with a clean record are confirmed without a call (switchable).
-- AlterTable
ALTER TABLE "checkout_settings" ADD COLUMN     "auto_confirm_trusted" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "orders" ADD COLUMN     "auto_confirmed" BOOLEAN NOT NULL DEFAULT false;

