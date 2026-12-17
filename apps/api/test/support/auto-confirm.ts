import type { PrismaService } from "../../src/prisma/prisma.service";

/**
 * For a spec that walks its orders through every status from PLACED: test
 * numbers like "0300 1234567" gather delivered orders across specs, which
 * would get their new orders confirmed automatically. Switches that off
 * for the spec (specs run one at a time) and returns how to put it back.
 */
export async function withoutAutoConfirm(prisma: PrismaService): Promise<() => Promise<void>> {
  // Read first: the value to put back is the one from before the change.
  const before = await prisma.checkoutSettings.findUnique({ where: { id: 1 } });
  await prisma.checkoutSettings.upsert({
    where: { id: 1 },
    create: { id: 1, autoConfirmTrusted: false },
    update: { autoConfirmTrusted: false },
  });
  return async () => {
    await prisma.checkoutSettings.update({
      where: { id: 1 },
      // No row before means the store was on the default: on.
      data: { autoConfirmTrusted: before?.autoConfirmTrusted ?? true },
    });
  };
}
