import { mountSuspended } from "@nuxt/test-utils/runtime";
import { flushPromises } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import { clearNuxtData } from "#imports";
import { jsonResponse, mockFetchRoutes } from "../../test/mock-fetch";
import CollectionsPage from "./index.vue";

function collection(id: string, name: string, overrides: Record<string, unknown> = {}) {
  return {
    id,
    name,
    slug: name.toLowerCase(),
    description: null,
    status: "ACTIVE",
    parentId: null,
    imageUrl: null,
    ...overrides,
  };
}

const page = (items: unknown[]) => ({
  data: { items, total: items.length, page: 1, pageSize: 100 },
});

describe("Collections page", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    clearNuxtData();
  });

  it("shows every collection, subcollections too, each opening its own page", async () => {
    mockFetchRoutes({
      "/collections": () =>
        jsonResponse(
          page([
            collection("c1", "Rings", { imageUrl: "http://img.test/rings.jpg" }),
            collection("c2", "Gold rings", { parentId: "c1" }),
          ]),
        ),
    });

    const wrapper = await mountSuspended(CollectionsPage, { route: "/collections" });
    await flushPromises();

    expect(wrapper.find("h1").text()).toBe("Collections");
    const tiles = wrapper.findAll("[data-collection-tile]");
    expect(tiles.map((tile) => [tile.text(), tile.attributes("href")])).toEqual([
      ["Rings", "/collections/rings"],
      ["Gold rings", "/collections/gold rings"],
    ]);
    expect(tiles[0]!.find("img").attributes("src")).toBe("http://img.test/rings.jpg");
    expect(tiles[0]!.find("img").attributes()).toMatchObject({
      loading: "lazy",
      decoding: "async",
      width: "400",
      height: "400",
    });
  });

  it("says so when there are no collections", async () => {
    mockFetchRoutes({ "/collections": () => jsonResponse(page([])) });

    const wrapper = await mountSuspended(CollectionsPage, { route: "/collections" });
    await flushPromises();

    expect(wrapper.text()).toContain("No collections yet.");
  });

  it("shows an alert when the collections can't be loaded", async () => {
    mockFetchRoutes({
      "/collections": () => jsonResponse({ error: { code: "INTERNAL", message: "Down" } }, 500),
    });

    const wrapper = await mountSuspended(CollectionsPage, { route: "/collections" });
    await flushPromises();

    expect(wrapper.find("[role='alert']").text()).toContain("couldn't load the collections");
  });
});
