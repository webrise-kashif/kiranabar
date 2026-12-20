import "dotenv/config";
import type { AppConfigService } from "../src/config/app-config.service";
import { validateEnv } from "../src/config/env.schema";
import { cleanTestData } from "../src/dev/clean-test-data";
import { PrismaService } from "../src/prisma/prisma.service";

/**
 * Removes the archived products, orders and shoppers that the store's
 * browser tests and local previews leave behind (see
 * src/dev/clean-test-data.ts for exactly what counts). Development only.
 * Run with `pnpm --filter @kiranabar/api db:clean-test-data`; the store's
 * browser tests also run it when they finish locally.
 */
async function main(): Promise<void> {
  const env = validateEnv(process.env);
  if (env.NODE_ENV === "production") {
    throw new Error("Refusing to clean test data in production.");
  }

  const prisma = new PrismaService({ databaseUrl: env.DATABASE_URL } as AppConfigService);
  try {
    const removed = await cleanTestData(prisma);
    console.log(
      `Removed test data: ${removed.products} products, ${removed.orders} orders, ${removed.users} shoppers, ${removed.emails} logged emails.`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
