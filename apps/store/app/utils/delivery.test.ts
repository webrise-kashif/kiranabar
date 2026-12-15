import { describe, expect, it } from "vitest";
import { expectedDelivery } from "./delivery";

// Pakistan time (UTC+5): the dates below are what a shopper in Pakistan sees.
const at = (iso: string) => new Date(iso);

describe("expectedDelivery (3 to 5 working days, Saturday and Sunday skipped)", () => {
  it("counts working days from the day after the order", () => {
    // Tuesday 15 Dec: Fri 18 is the 3rd working day; Tue 22 the 5th (19-20 are a weekend).
    expect(expectedDelivery(at("2026-12-15T10:00:00+05:00"))).toBe("18 – 22 December");
  });

  it("starts counting on Monday for a weekend order", () => {
    // Saturday 19 Dec: Mon 21 is the 1st working day.
    expect(expectedDelivery(at("2026-12-19T10:00:00+05:00"))).toBe("23 – 25 December");
  });

  it("names both months when the window crosses into the next", () => {
    // Monday 28 Dec: Thu 31 Dec, then Fri 1, Mon 4 Jan.
    expect(expectedDelivery(at("2026-12-28T10:00:00+05:00"))).toBe("31 December – 4 January");
  });

  it("uses the date in Pakistan, not the server's", () => {
    // 21:00 UTC on Friday 18 Dec is already Saturday 19 Dec, 02:00, in Pakistan.
    expect(expectedDelivery(at("2026-12-18T21:00:00Z"))).toBe("23 – 25 December");
  });
});
