import type { MyReview, ProductReviews as ProductReviewsData, Review } from "@kiranabar/types";
import { mountSuspended } from "@nuxt/test-utils/runtime";
import { flushPromises } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import { clearNuxtData, useState } from "#imports";
import { jsonResponse, mockFetchRoutes, requestedUrls } from "../test/mock-fetch";
import ProductReviews from "./ProductReviews.vue";

function review(overrides: Partial<Review> = {}): Review {
  return {
    id: "r1",
    productId: "p1",
    rating: 5,
    title: "Lovely",
    body: "Didn't tarnish.\nWore it daily.",
    authorName: "Jane D.",
    reply: null,
    repliedAt: null,
    createdAt: "2026-12-01T10:00:00.000Z",
    updatedAt: "2026-12-01T10:00:00.000Z",
    ...overrides,
  };
}

function reviews(items: Review[], overrides: Partial<ProductReviewsData> = {}) {
  return {
    data: {
      items,
      total: items.length,
      page: 1,
      pageSize: 10,
      summary: {
        average: 4.5,
        count: 2,
        breakdown: { 1: 0, 2: 0, 3: 0, 4: 1, 5: 1 },
      },
      ...overrides,
    } satisfies ProductReviewsData,
  };
}

const NONE = reviews([], {
  summary: { average: null, count: 0, breakdown: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 } },
});

const USER = {
  id: "u1",
  email: "jane@example.com",
  role: "CUSTOMER" as const,
  createdAt: "2026-01-01T00:00:00.000Z",
};

const mine = (overrides: Partial<MyReview> = {}) => ({
  data: { canReview: true, review: null, suggestedName: "Jane D.", ...overrides },
});

const mounted: { unmount(): void }[] = [];

async function mountSection() {
  const wrapper = await mountSuspended(ProductReviews, { props: { product: "gold-hoops" } });
  mounted.push(wrapper);
  await flushPromises();
  return wrapper;
}

describe("ProductReviews", () => {
  afterEach(() => {
    mounted.splice(0).forEach((wrapper) => wrapper.unmount());
    vi.unstubAllGlobals();
    clearNuxtData();
    useState("auth-user").value = null;
  });

  it("sums up the ratings: the average, the count, and how many gave each star", async () => {
    mockFetchRoutes({ "/reviews": () => jsonResponse(reviews([review()])) });

    const wrapper = await mountSection();

    const summary = wrapper.get("[data-review-summary]");
    expect(summary.get("[data-average]").text()).toBe("4.5");
    expect(summary.text()).toContain("Based on 2 reviews");
    const bars = summary.findAll("[data-breakdown] li").map((row) => row.text());
    expect(bars).toEqual(["5 stars 1", "4 stars 1", "3 stars 0", "2 stars 0", "1 star 0"]);
  });

  it("lists each review with its stars, words, name, date, and the store's reply", async () => {
    mockFetchRoutes({
      "/reviews": () =>
        jsonResponse(
          reviews([review({ reply: "Thank you, Jane!", repliedAt: "2026-12-02T10:00:00.000Z" })]),
        ),
    });

    const wrapper = await mountSection();

    const item = wrapper.get("[data-review]");
    expect(item.get("[role='img']").attributes("aria-label")).toBe("Rated 5 out of 5");
    expect(item.get("h3").text()).toBe("Lovely");
    // Line breaks the buyer typed are kept.
    expect(item.get("[data-review-body]").classes()).toContain("whitespace-pre-line");
    expect(item.get("[data-review-body]").text()).toBe("Didn't tarnish.\nWore it daily.");
    expect(item.text()).toContain("Jane D.");
    expect(item.text()).toContain("Verified purchase");
    expect(item.text()).toContain("1 Dec 2026");
    expect(item.get("[data-store-reply]").text()).toContain("Thank you, Jane!");
  });

  it("says so when nobody has reviewed it yet", async () => {
    mockFetchRoutes({ "/reviews": () => jsonResponse(NONE) });

    const wrapper = await mountSection();

    expect(wrapper.text()).toContain("No reviews yet.");
    expect(wrapper.find("[data-review-summary]").exists()).toBe(false);
  });

  it("re-sorts by rating, starting again from the first page", async () => {
    const fetchMock = mockFetchRoutes({
      "/reviews": (url) =>
        jsonResponse(
          reviews(
            url.searchParams.get("sort") === "lowest"
              ? [review({ id: "r2", authorName: "Ali", rating: 2 }), review()]
              : [review(), review({ id: "r2", authorName: "Ali", rating: 2 })],
          ),
        ),
    });
    const wrapper = await mountSection();

    await wrapper.get("select").setValue("lowest");
    await flushPromises();

    const last = requestedUrls(fetchMock, "/reviews").at(-1)!;
    expect(last.searchParams.get("sort")).toBe("lowest");
    expect(last.searchParams.get("page")).toBe("1");
    expect(wrapper.findAll("[data-review]").map((item) => item.find("p").text())).toEqual([
      "Ali",
      "Jane D.",
    ]);
  });

  it("shows more reviews a page at a time, until there are no more", async () => {
    mockFetchRoutes({
      "/reviews": (url) =>
        jsonResponse(
          url.searchParams.get("page") === "2"
            ? reviews([review({ id: "r11", authorName: "Eleven" })], { total: 11, page: 2 })
            : reviews(
                Array.from({ length: 10 }, (_, i) => review({ id: `r${i}` })),
                { total: 11 },
              ),
        ),
    });
    const wrapper = await mountSection();
    expect(wrapper.findAll("[data-review]")).toHaveLength(10);

    await wrapper.get("[data-more-reviews]").trigger("click");
    await flushPromises();

    expect(wrapper.findAll("[data-review]")).toHaveLength(11);
    expect(wrapper.text()).toContain("Eleven");
    expect(wrapper.find("[data-more-reviews]").exists()).toBe(false);
  });

  describe("writing a review", () => {
    it("asks a visitor to sign in, and brings them back here afterwards", async () => {
      mockFetchRoutes({ "/reviews": () => jsonResponse(NONE) });

      const wrapper = await mountSection();

      const link = wrapper.get("[data-write-review] a");
      expect(link.text()).toBe("Sign in");
      expect(link.attributes("href")).toBe("/account?redirect=/products/gold-hoops");
    });

    it("tells a signed-in shopper who hasn't received it yet when they can", async () => {
      useState("auth-user").value = USER;
      mockFetchRoutes({
        "/reviews/mine": () => jsonResponse(mine({ canReview: false, suggestedName: null })),
        "/reviews": () => jsonResponse(NONE),
      });

      const wrapper = await mountSection();

      expect(wrapper.get("[data-write-review]").text()).toContain(
        "You can review this once your order has been delivered.",
      );
      expect(wrapper.find("form").exists()).toBe(false);
    });

    it("lets a buyer rate and review it, starting from their suggested name", async () => {
      useState("auth-user").value = USER;
      let sent: unknown;
      let written = false;
      mockFetchRoutes({
        "/reviews/mine": (_url, init) => {
          if (init?.method === "PUT") {
            sent = JSON.parse(init.body as string);
            written = true;
            return jsonResponse({ data: review({ rating: 4 }) });
          }
          return jsonResponse(
            mine(written ? { review: { ...review({ rating: 4 }), status: "VISIBLE" } } : {}),
          );
        },
        "/reviews": () => jsonResponse(written ? reviews([review({ rating: 4 })]) : NONE),
      });
      const wrapper = await mountSection();

      const form = wrapper.get("form");
      expect((form.get("input[name='authorName']").element as HTMLInputElement).value).toBe(
        "Jane D.",
      );
      await form.get("input[type='radio'][value='4']").setValue(true);
      await form.get("input[name='title']").setValue("Lovely");
      await form.get("textarea").setValue("Didn't tarnish.");
      await form.trigger("submit");
      await flushPromises();

      expect(sent).toEqual({
        rating: 4,
        authorName: "Jane D.",
        title: "Lovely",
        body: "Didn't tarnish.",
      });
      expect(wrapper.text()).toContain("Thanks for your review!");
      expect(wrapper.findAll("[data-review]")).toHaveLength(1);
      expect(wrapper.find("form").exists()).toBe(false);
    });

    it("asks for a star rating before sending anything", async () => {
      useState("auth-user").value = USER;
      const fetchMock = mockFetchRoutes({
        "/reviews/mine": () => jsonResponse(mine()),
        "/reviews": () => jsonResponse(NONE),
      });
      const wrapper = await mountSection();

      await wrapper.get("form").trigger("submit");
      await flushPromises();

      expect(wrapper.get("form [role='alert']").text()).toBe("Choose a star rating.");
      expect(fetchMock.mock.calls.some(([, init]) => init?.method === "PUT")).toBe(false);
    });

    it("shows the buyer's own review, which they can edit or delete", async () => {
      useState("auth-user").value = USER;
      let deleted = false;
      mockFetchRoutes({
        "/reviews/mine": (_url, init) => {
          if (init?.method === "DELETE") {
            deleted = true;
            return jsonResponse({ data: { success: true } });
          }
          return jsonResponse(
            mine(deleted ? {} : { review: { ...review({ rating: 3 }), status: "VISIBLE" } }),
          );
        },
        "/reviews": () => jsonResponse(NONE),
      });
      vi.stubGlobal(
        "confirm",
        vi.fn(() => true),
      );
      const wrapper = await mountSection();

      const own = wrapper.get("[data-my-review]");
      expect(own.text()).toContain("Your review");
      expect(own.get("[role='img']").attributes("aria-label")).toBe("Rated 3 out of 5");

      await own.get("button[data-edit]").trigger("click");
      const form = wrapper.get("form");
      expect((form.get("input[type='radio'][value='3']").element as HTMLInputElement).checked).toBe(
        true,
      );
      expect((form.get("input[name='title']").element as HTMLInputElement).value).toBe("Lovely");
      await form.get("button[data-cancel]").trigger("click");

      await wrapper.get("[data-my-review] button[data-delete]").trigger("click");
      await flushPromises();
      expect(wrapper.find("[data-my-review]").exists()).toBe(false);
      expect(wrapper.find("form").exists()).toBe(true);
    });

    it("tells the buyer when the store has hidden their review", async () => {
      useState("auth-user").value = USER;
      mockFetchRoutes({
        "/reviews/mine": () => jsonResponse(mine({ review: { ...review(), status: "HIDDEN" } })),
        "/reviews": () => jsonResponse(NONE),
      });

      const wrapper = await mountSection();

      expect(wrapper.get("[data-my-review]").text()).toContain(
        "The store has hidden this review, so other shoppers can't see it.",
      );
    });
  });
});
