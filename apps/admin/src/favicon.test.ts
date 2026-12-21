import { describe, expect, it } from "vitest";
// The admin's page shell, which the component tests never render.
import html from "../index.html?raw";

// What's in public/, served as-is at the site's root.
const publicFiles = Object.keys(import.meta.glob("../public/*.png")).map((path) =>
  path.replace("../public", ""),
);

describe("favicon", () => {
  it.each([
    ["16x16", "/favicon.png"],
    ["32x32", "/favicon-2x.png"],
    ["64x64", "/favicon-4x.png"],
  ])("links the %s icon, and the file is there to serve", (sizes, href) => {
    expect(html).toContain(`<link rel="icon" type="image/png" sizes="${sizes}" href="${href}" />`);
    expect(publicFiles).toContain(href);
  });
});
