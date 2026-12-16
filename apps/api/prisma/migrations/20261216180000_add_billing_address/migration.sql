-- A billing address, when it's different from delivery (all null = same as delivery).
-- AlterTable
ALTER TABLE "orders" ADD COLUMN     "billing_city" TEXT,
ADD COLUMN     "billing_country" VARCHAR(2),
ADD COLUMN     "billing_line1" TEXT,
ADD COLUMN     "billing_line2" TEXT,
ADD COLUMN     "billing_name" TEXT,
ADD COLUMN     "billing_postal_code" TEXT,
ADD COLUMN     "billing_state" TEXT;
