import { describe, expect, it } from "vitest";
import { formatMoney } from "./money";

// Intl puts a no-break space between "Rs" and the amount, so they never wrap apart.
const rs = (amount: string) => `Rs\u00a0${amount}`;

describe("formatMoney", () => {
  it("shows whole-rupee prices without decimals", () => {
    expect(formatMoney("1500.00", "PKR")).toBe(rs("1,500"));
    expect(formatMoney("25", "PKR")).toBe(rs("25"));
  });

  it("never rounds away paisa: a fractional price shows both decimals", () => {
    expect(formatMoney("24.99", "PKR")).toBe(rs("24.99"));
    expect(formatMoney("24.50", "PKR")).toBe(rs("24.50"));
    expect(formatMoney("1299.05", "PKR")).toBe(rs("1,299.05"));
  });

  it("keeps two decimals for dollar amounts (e.g. an order placed in USD)", () => {
    expect(formatMoney("24.90", "USD")).toBe("$24.90");
    expect(formatMoney("25.00", "USD")).toBe("$25.00");
  });
});
