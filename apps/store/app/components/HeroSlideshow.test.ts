import type { Slide } from "@kiranabar/types";
import { mountSuspended } from "@nuxt/test-utils/runtime";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import HeroSlideshow from "./HeroSlideshow.vue";

function slide(overrides: Partial<Slide> = {}): Slide {
  return {
    id: "s1",
    imageUrl: "https://cdn.example.com/s1-wide.jpg",
    mobileImageUrl: null,
    heading: "Winter sale",
    text: "Up to 50% off",
    buttonLabel: "Shop now",
    buttonUrl: "/products",
    position: 0,
    isActive: true,
    startsAt: null,
    endsAt: null,
    createdAt: "2026-12-01T00:00:00.000Z",
    updatedAt: "2026-12-01T00:00:00.000Z",
    ...overrides,
  };
}

const THREE = [
  slide(),
  slide({ id: "s2", heading: "New rings", buttonLabel: null, buttonUrl: null }),
  slide({ id: "s3", heading: "Bracelets" }),
];

/** Pretends the visitor has (or hasn't) asked their device for reduced motion. */
function prefersReducedMotion(reduce: boolean) {
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query: string) => ({
      matches: reduce && query.includes("prefers-reduced-motion"),
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
}

async function mountShow(slides: Slide[]) {
  return mountSuspended(HeroSlideshow, { props: { slides } });
}

/** The heading of the slide that isn't hidden. */
function currentHeading(wrapper: Awaited<ReturnType<typeof mountShow>>) {
  return wrapper.find("[data-slide]:not([aria-hidden='true']) h2").text();
}

describe("HeroSlideshow", () => {
  beforeEach(() => {
    prefersReducedMotion(false);
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("shows the first slide's heading, text, and button; hides the others from screen readers", async () => {
    const wrapper = await mountShow(THREE);

    const slides = wrapper.findAll("[data-slide]");
    expect(slides).toHaveLength(3);
    expect(slides[0]!.attributes("aria-hidden")).toBeUndefined();
    expect(slides[0]!.find("h2").text()).toBe("Winter sale");
    expect(slides[0]!.text()).toContain("Up to 50% off");
    expect(slides[0]!.find("a").attributes("href")).toBe("/products");
    expect(slides[0]!.find("a").text()).toBe("Shop now");
    expect(slides[1]!.attributes("aria-hidden")).toBe("true");
    expect(slides[1]!.attributes("inert")).toBeDefined();
    expect(slides[1]!.find("a").exists()).toBe(false);
  });

  it("uses the phone image on small screens when there is one", async () => {
    const wrapper = await mountShow([
      slide({ mobileImageUrl: "https://cdn.example.com/s1-tall.jpg" }),
      slide({ id: "s2" }),
    ]);

    const [withPhone, without] = wrapper.findAll("[data-slide] picture");
    expect(withPhone!.find("source").attributes()).toMatchObject({
      media: "(max-width: 639px)",
      srcset: "https://cdn.example.com/s1-tall.jpg",
    });
    expect(withPhone!.find("img").attributes("src")).toBe("https://cdn.example.com/s1-wide.jpg");
    expect(without!.find("source").exists()).toBe(false);
  });

  it("opens an outside link as a plain link", async () => {
    const wrapper = await mountShow([slide({ buttonUrl: "https://example.com/sale" })]);

    expect(wrapper.find("[data-slide] a").attributes("href")).toBe("https://example.com/sale");
  });

  it("moves with the arrows, wrapping round at either end", async () => {
    const wrapper = await mountShow(THREE);
    const next = wrapper.get("button[aria-label='Next slide']");
    const previous = wrapper.get("button[aria-label='Previous slide']");

    await next.trigger("click");
    expect(currentHeading(wrapper)).toBe("New rings");
    await next.trigger("click");
    await next.trigger("click");
    expect(currentHeading(wrapper)).toBe("Winter sale");
    await previous.trigger("click");
    expect(currentHeading(wrapper)).toBe("Bracelets");
  });

  it("jumps to a slide from its dot, marking the current one", async () => {
    const wrapper = await mountShow(THREE);

    await wrapper.get("button[aria-label='Go to slide 3']").trigger("click");

    expect(currentHeading(wrapper)).toBe("Bracelets");
    expect(wrapper.get("button[aria-label='Go to slide 3']").attributes("aria-current")).toBe(
      "true",
    );
    expect(
      wrapper.get("button[aria-label='Go to slide 1']").attributes("aria-current"),
    ).toBeUndefined();
  });

  it("follows a swipe: left for the next slide, right for the previous", async () => {
    const wrapper = await mountShow(THREE);
    const track = wrapper.get("[data-slides]");

    await track.trigger("pointerdown", { clientX: 300 });
    await track.trigger("pointerup", { clientX: 200 });
    expect(currentHeading(wrapper)).toBe("New rings");

    await track.trigger("pointerdown", { clientX: 200 });
    await track.trigger("pointerup", { clientX: 300 });
    expect(currentHeading(wrapper)).toBe("Winter sale");

    // A small wobble (a tap) isn't a swipe.
    await track.trigger("pointerdown", { clientX: 200 });
    await track.trigger("pointerup", { clientX: 215 });
    expect(currentHeading(wrapper)).toBe("Winter sale");
  });

  it("advances by itself every 5 seconds", async () => {
    const wrapper = await mountShow(THREE);

    vi.advanceTimersByTime(4999);
    await wrapper.vm.$nextTick();
    expect(currentHeading(wrapper)).toBe("Winter sale");

    vi.advanceTimersByTime(1);
    await wrapper.vm.$nextTick();
    expect(currentHeading(wrapper)).toBe("New rings");
  });

  it("pauses while the pointer is over it or something in it has focus", async () => {
    const wrapper = await mountShow(THREE);
    const show = wrapper.get("[data-slideshow]");

    await show.trigger("mouseenter");
    vi.advanceTimersByTime(15000);
    await wrapper.vm.$nextTick();
    expect(currentHeading(wrapper)).toBe("Winter sale");

    await show.trigger("mouseleave");
    await show.trigger("focusin");
    vi.advanceTimersByTime(15000);
    await wrapper.vm.$nextTick();
    expect(currentHeading(wrapper)).toBe("Winter sale");

    await show.trigger("focusout");
    vi.advanceTimersByTime(5000);
    await wrapper.vm.$nextTick();
    expect(currentHeading(wrapper)).toBe("New rings");
  });

  it("doesn't move by itself for visitors who asked for reduced motion", async () => {
    prefersReducedMotion(true);
    const wrapper = await mountShow(THREE);

    vi.advanceTimersByTime(15000);
    await wrapper.vm.$nextTick();

    expect(currentHeading(wrapper)).toBe("Winter sale");
  });

  it("is a still banner with a single slide: no arrows, no dots", async () => {
    const wrapper = await mountShow([slide()]);

    expect(wrapper.find("button[aria-label='Next slide']").exists()).toBe(false);
    expect(wrapper.find("button[aria-label='Go to slide 1']").exists()).toBe(false);
  });

  it("leaves out the text panel for an image-only slide", async () => {
    const wrapper = await mountShow([
      slide({ heading: null, text: null, buttonLabel: null, buttonUrl: null }),
    ]);

    expect(wrapper.find("[data-slide] [data-slide-text]").exists()).toBe(false);
  });
});
