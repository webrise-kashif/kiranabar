-- The store now sells in PKR (STORE_CURRENCY in packages/validation).
-- Named by hand so it sorts after 20261215120100: a generated (UTC)
-- timestamp from today would run before the collections rename.

-- AlterTable
ALTER TABLE "products" ALTER COLUMN "currency" SET DEFAULT 'PKR';
ALTER TABLE "product_variants" ALTER COLUMN "currency" SET DEFAULT 'PKR';

-- The API assumes every product and variant is priced in the store
-- currency, so existing catalog rows are relabelled. Amounts are NOT
-- converted -- re-enter prices in rupees. Orders keep the currency they
-- were placed in (a receipt never changes).
UPDATE "products" SET "currency" = 'PKR' WHERE "currency" <> 'PKR';
UPDATE "product_variants" SET "currency" = 'PKR' WHERE "currency" <> 'PKR';
