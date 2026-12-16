import { mountSuspended } from "@nuxt/test-utils/runtime";
import { describe, expect, it } from "vitest";
import StarRating from "./StarRating.vue";

describe("StarRating", () => {
  it("names the rating for screen readers, and draws five stars", async () => {
    const wrapper = await mountSuspended(StarRating, { props: { value: 4 } });

    expect(wrapper.attributes("role")).toBe("img");
    expect(wrapper.attributes("aria-label")).toBe("Rated 4 out of 5");
    expect(wrapper.findAll("[data-star]")).toHaveLength(5);
  });

  it("fills stars to the nearest half", async () => {
    const fills = async (value: number) => {
      const wrapper = await mountSuspended(StarRating, { props: { value } });
      return wrapper.findAll("[data-star]").map((star) => star.attributes("data-star"));
    };

    expect(await fills(3.5)).toEqual(["full", "full", "full", "half", "empty"]);
    expect(await fills(4.7)).toEqual(["full", "full", "full", "full", "half"]);
    expect(await fills(4.8)).toEqual(["full", "full", "full", "full", "full"]);
    expect(await fills(1.2)).toEqual(["full", "empty", "empty", "empty", "empty"]);
  });

  it("gives the exact average in words", async () => {
    const wrapper = await mountSuspended(StarRating, { props: { value: 4.7 } });

    expect(wrapper.attributes("aria-label")).toBe("Rated 4.7 out of 5");
  });
});
