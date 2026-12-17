import { describe, expect, it } from "vitest";
import { parseRichText } from "./rich-text";

describe("parseRichText", () => {
  it("splits paragraphs at blank lines, keeping single line breaks inside one", () => {
    expect(parseRichText("First line\nsame paragraph\n\nSecond paragraph")).toEqual([
      { kind: "paragraph", lines: [[{ text: "First line" }], [{ text: "same paragraph" }]] },
      { kind: "paragraph", lines: [[{ text: "Second paragraph" }]] },
    ]);
  });

  it("marks **bold** and *italic* (or __bold__ and _italic_) text", () => {
    expect(parseRichText("Our **Steel Set**, a __daily__ *essential* and _more_.")).toEqual([
      {
        kind: "paragraph",
        lines: [
          [
            { text: "Our " },
            { text: "Steel Set", bold: true },
            { text: ", a " },
            { text: "daily", bold: true },
            { text: " " },
            { text: "essential", italic: true },
            { text: " and " },
            { text: "more", italic: true },
            { text: "." },
          ],
        ],
      },
    ]);
  });

  it("marks ***both*** at once", () => {
    expect(parseRichText("A ***rare*** find")).toEqual([
      {
        kind: "paragraph",
        lines: [[{ text: "A " }, { text: "rare", bold: true, italic: true }, { text: " find" }]],
      },
    ]);
  });

  it("leaves stray markers and underscores inside words as they are", () => {
    expect(parseRichText("5 * 3 = 15, size_large, **unfinished")).toEqual([
      { kind: "paragraph", lines: [[{ text: "5 * 3 = 15, size_large, **unfinished" }]] },
    ]);
  });

  it("turns lines starting with -, * or • into a bulleted list", () => {
    expect(parseRichText("Features:\n- **Steel** body\n* Easy grip\n• Rust free")).toEqual([
      { kind: "paragraph", lines: [[{ text: "Features:" }]] },
      {
        kind: "list",
        ordered: false,
        items: [
          [{ text: "Steel", bold: true }, { text: " body" }],
          [{ text: "Easy grip" }],
          [{ text: "Rust free" }],
        ],
      },
    ]);
  });

  it("turns lines starting with 1. or 1) into a numbered list", () => {
    expect(parseRichText("1. Unbox\n2) Fit to the tap\n\nDone.")).toEqual([
      { kind: "list", ordered: true, items: [[{ text: "Unbox" }], [{ text: "Fit to the tap" }]] },
      { kind: "paragraph", lines: [[{ text: "Done." }]] },
    ]);
  });

  it("turns lines starting with # into headings", () => {
    expect(parseRichText("## What's in the box\n- Shower head")).toEqual([
      { kind: "heading", content: [{ text: "What's in the box" }] },
      { kind: "list", ordered: false, items: [[{ text: "Shower head" }]] },
    ]);
  });

  it("handles Windows line endings and gives nothing for blank text", () => {
    expect(parseRichText("One\r\n\r\nTwo")).toHaveLength(2);
    expect(parseRichText("  \n ")).toEqual([]);
  });
});
