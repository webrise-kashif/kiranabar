-- The store's contact details, editable in the admin (defaults: today's details).
-- CreateTable
CREATE TABLE "store_contact" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "phone" TEXT NOT NULL DEFAULT '+923344695252',
    "whatsapp" TEXT NOT NULL DEFAULT '+923344695252',
    "email" TEXT NOT NULL DEFAULT 'kiranabarofficial@gmail.com',
    "location" TEXT NOT NULL DEFAULT 'Islamabad, Pakistan',
    "hours" TEXT NOT NULL DEFAULT 'Monday to Saturday, 7:00 AM – 5:00 PM',
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "store_contact_pkey" PRIMARY KEY ("id")
);

