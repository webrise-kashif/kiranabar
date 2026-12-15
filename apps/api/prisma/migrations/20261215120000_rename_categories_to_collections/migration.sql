-- Renames "category" to "collection" in place. Every statement is a rename,
-- never a drop and re-create, so existing collections and each product's
-- link to its collection are kept.

-- AlterEnum
ALTER TYPE "CategoryStatus" RENAME TO "CollectionStatus";

-- RenameTable
ALTER TABLE "categories" RENAME TO "collections";
ALTER TABLE "collections" RENAME CONSTRAINT "categories_pkey" TO "collections_pkey";
ALTER TABLE "collections" RENAME CONSTRAINT "categories_parent_id_fkey" TO "collections_parent_id_fkey";
ALTER INDEX "categories_slug_key" RENAME TO "collections_slug_key";
ALTER INDEX "categories_parent_id_idx" RENAME TO "collections_parent_id_idx";
ALTER INDEX "categories_status_idx" RENAME TO "collections_status_idx";

-- RenameColumn
ALTER TABLE "products" RENAME COLUMN "category_id" TO "collection_id";
ALTER TABLE "products" RENAME CONSTRAINT "products_category_id_fkey" TO "products_collection_id_fkey";
ALTER INDEX "products_category_id_idx" RENAME TO "products_collection_id_idx";
