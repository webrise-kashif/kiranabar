-- Staff's wording for customer emails (only the ones they've changed).
-- CreateEnum
CREATE TYPE "EmailKind" AS ENUM ('ORDER_PLACED', 'ORDER_CONFIRMED', 'ORDER_SHIPPED', 'ORDER_DELIVERED', 'ORDER_CANCELLED', 'REVIEW_REMINDER');

-- CreateTable
CREATE TABLE "email_wording" (
    "kind" "EmailKind" NOT NULL,
    "subject" TEXT NOT NULL,
    "heading" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "email_wording_pkey" PRIMARY KEY ("kind")
);

