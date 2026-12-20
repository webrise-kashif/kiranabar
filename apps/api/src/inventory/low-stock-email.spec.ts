import { describe, expect, it } from "vitest";
import { lowStockEmail, type RanLow } from "./low-stock-email";

const BANGLE: RanLow = { productName: "Gold Bangle", variant: null, sku: "BANGLE-1", left: 2 };
const HOODIE: RanLow = {
  productName: "Hoodie",
  variant: "Color: Red · Size: M",
  sku: "HOODIE-RED-M",
  left: 0,
};
const OPTIONS = {
  to: ["orders@kiranabar.pk", "owner@example.com"],
  adminUrl: "https://admin.kiranabar.pk",
  threshold: 5,
};

describe("lowStockEmail", () => {
  it("goes to the staff", () => {
    expect(lowStockEmail([BANGLE], OPTIONS).to).toBe("orders@kiranabar.pk, owner@example.com");
  });

  it("names the item and how many are left in the subject, when it's one", () => {
    expect(lowStockEmail([BANGLE], OPTIONS).subject).toBe("Running low: Gold Bangle — 2 left");
    expect(lowStockEmail([HOODIE], OPTIONS).subject).toBe(
      "Sold out: Hoodie (Color: Red · Size: M)",
    );
  });

  it("counts them in the subject when several ran low at once", () => {
    expect(lowStockEmail([BANGLE, HOODIE], OPTIONS).subject).toBe("Running low: 2 items");
  });

  it("lists each item with its SKU and what's left, and the level that set it off", () => {
    const { html, text } = lowStockEmail([BANGLE, HOODIE], OPTIONS);

    for (const body of [html, text]) {
      expect(body).toContain("Gold Bangle");
      expect(body).toContain("BANGLE-1");
      expect(body).toContain("2 left");
      expect(body).toContain("Hoodie (Color: Red · Size: M)");
      expect(body).toContain("Sold out");
      expect(body).toContain("5 or fewer");
    }
  });

  it("links to the admin's Products list, filtered to what's running low", () => {
    expect(lowStockEmail([BANGLE], OPTIONS).html).toContain(
      'href="https://admin.kiranabar.pk/products?stock=low"',
    );
  });

  it("escapes product names", () => {
    const { html } = lowStockEmail([{ ...BANGLE, productName: "Pots & <Pans>" }], OPTIONS);

    expect(html).toContain("Pots &amp; &lt;Pans&gt;");
  });

  it("is labelled for the email log as a low-stock warning, about no one order", () => {
    const email = lowStockEmail([BANGLE], OPTIONS);

    expect(email.kind).toBe("LOW_STOCK");
    expect(email.orderId).toBeUndefined();
  });
});
