import { describe, expect, it } from "vitest";
import {
  adminReviewQuerySchema,
  moderateReviewSchema,
  reviewQuerySchema,
  writeReviewSchema,
} from "./review";

describe("writeReviewSchema", () => {
  it("accepts a star rating and a name, trimming text and dropping blank optional fields", () => {
    expect(
      writeReviewSchema.parse({
        rating: 5,
        authorName: "  Jane D. ",
        title: " ",
        body: " Lovely ",
      }),
    ).toEqual({ rating: 5, authorName: "Jane D.", body: "Lovely" });
  });

  it.each([0, 6, 3.5, "4"])("rejects a rating of %s (whole stars, 1 to 5)", (rating) => {
    expect(writeReviewSchema.safeParse({ rating, authorName: "Jane" }).success).toBe(false);
  });

  it("needs a name to show with the review", () => {
    const result = writeReviewSchema.safeParse({ rating: 4, authorName: "  " });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe("Add the name to show with your review");
  });

  it("caps the title, text and name lengths", () => {
    expect(writeReviewSchema.safeParse({ rating: 4, authorName: "x".repeat(41) }).success).toBe(
      false,
    );
    expect(
      writeReviewSchema.safeParse({ rating: 4, authorName: "Jane", title: "x".repeat(121) })
        .success,
    ).toBe(false);
    expect(
      writeReviewSchema.safeParse({ rating: 4, authorName: "Jane", body: "x".repeat(2001) })
        .success,
    ).toBe(false);
  });
});

describe("reviewQuerySchema", () => {
  it("defaults to the newest first, 10 at a time", () => {
    expect(reviewQuerySchema.parse({})).toEqual({ page: 1, pageSize: 10, sort: "newest" });
  });

  it("sorts by rating, either way", () => {
    expect(reviewQuerySchema.parse({ sort: "highest" }).sort).toBe("highest");
    expect(reviewQuerySchema.parse({ sort: "lowest" }).sort).toBe("lowest");
    expect(reviewQuerySchema.safeParse({ sort: "oldest" }).success).toBe(false);
  });
});

describe("adminReviewQuerySchema", () => {
  it("filters by status, star rating, and product", () => {
    expect(
      adminReviewQuerySchema.parse({
        status: "HIDDEN",
        rating: "2",
        productId: "0193f1a2-0000-7000-8000-000000000001",
      }),
    ).toMatchObject({ status: "HIDDEN", rating: 2, page: 1, pageSize: 20 });
  });

  it("rejects an unknown status or rating", () => {
    expect(adminReviewQuerySchema.safeParse({ status: "DELETED" }).success).toBe(false);
    expect(adminReviewQuerySchema.safeParse({ rating: "9" }).success).toBe(false);
  });
});

describe("moderateReviewSchema", () => {
  it("hides or shows a review, and sets or clears the store's reply", () => {
    expect(moderateReviewSchema.parse({ status: "HIDDEN" })).toEqual({ status: "HIDDEN" });
    expect(moderateReviewSchema.parse({ reply: " Thank you! " })).toEqual({ reply: "Thank you!" });
    expect(moderateReviewSchema.parse({ reply: null })).toEqual({ reply: null });
  });

  it("treats a blank reply as clearing it", () => {
    expect(moderateReviewSchema.parse({ reply: "   " })).toEqual({ reply: null });
  });

  it("needs something to change", () => {
    expect(moderateReviewSchema.safeParse({}).success).toBe(false);
  });
});
