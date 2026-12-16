import { Prisma } from "@prisma/client";

/** "Rs 1,500" / "Rs 1,850.50" -- the way the store shows prices, in plain text. */
export function formatRupees(amount: Prisma.Decimal | string): string {
  const value = new Prisma.Decimal(amount).toNumber();
  return new Intl.NumberFormat("en-PK", {
    style: "currency",
    currency: "PKR",
    minimumFractionDigits: Number.isInteger(value) ? 0 : 2,
    maximumFractionDigits: 2,
  })
    .format(value)
    .replace(/\u00a0/g, " "); // Intl puts a no-break space after "Rs"; messages are plain text.
}
