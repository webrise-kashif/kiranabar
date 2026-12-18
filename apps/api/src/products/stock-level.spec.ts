import { describe, expect, it } from "vitest";
import { stockSummary } from "./stock-level";

const inventory = (quantityAvailable: number) => ({ quantityAvailable });
const variant = (quantityAvailable: number, status = "ACTIVE") => ({
  status,
  inventory: inventory(quantityAvailable),
});

describe("stockSummary", () => {
  it("rates a product without variants by its own stock", () => {
    expect(stockSummary({ inventory: inventory(20), variants: [] }, 5)).toEqual({
      available: 20,
      level: "OK",
    });
    expect(stockSummary({ inventory: inventory(5), variants: [] }, 5)).toEqual({
      available: 5,
      level: "LOW",
    });
    expect(stockSummary({ inventory: inventory(0), variants: [] }, 5)).toEqual({
      available: 0,
      level: "OUT",
    });
    expect(stockSummary({ inventory: null, variants: [] }, 5)).toEqual({
      available: 0,
      level: "OUT",
    });
  });

  it("rates a product with variants by its on-sale variants, not its own count", () => {
    expect(
      stockSummary({ inventory: inventory(0), variants: [variant(10), variant(30)] }, 5),
    ).toEqual({ available: 40, level: "OK" });
  });

  it("is low when any on-sale variant is at the level or below", () => {
    expect(
      stockSummary({ inventory: inventory(99), variants: [variant(0), variant(30)] }, 5),
    ).toEqual({ available: 30, level: "LOW" });
  });

  it("is out when every on-sale variant has sold out", () => {
    expect(
      stockSummary({ inventory: inventory(99), variants: [variant(0), variant(0)] }, 5),
    ).toEqual({ available: 0, level: "OUT" });
  });

  it("leaves out variants that aren't on sale", () => {
    expect(
      stockSummary({ inventory: inventory(0), variants: [variant(1, "ARCHIVED"), variant(12)] }, 5),
    ).toEqual({ available: 12, level: "OK" });
  });

  it("falls back to the product's own stock when no variant is on sale", () => {
    expect(stockSummary({ inventory: inventory(3), variants: [variant(50, "DRAFT")] }, 5)).toEqual({
      available: 3,
      level: "LOW",
    });
  });
});
