import { describe, expect, it } from "vitest";
import { formatMoney, saving } from "./money";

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

describe("saving", () => {
  it("gives the amount saved, exactly, and the whole percent off", () => {
    expect(saving("3999.00", "1619.10")).toEqual({ amount: "2379.90", percentOff: 59 });
    expect(saving("24.99", "19.99")).toEqual({ amount: "5.00", percentOff: 20 });
  });

  it("rounds the percent down, never promising more off than the real discount", () => {
    // 1 of 3 is 33.3%, 2 of 3 is 66.7%: shown as 33% and 66%.
    expect(saving("3", "2")?.percentOff).toBe(33);
    expect(saving("3", "1")?.percentOff).toBe(66);
  });

  it("is null when there's nothing saved", () => {
    expect(saving("1500", null)).toBeNull();
    expect(saving("1500", "1500.00")).toBeNull();
  });
});
