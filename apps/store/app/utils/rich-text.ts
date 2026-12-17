/**
 * The small set of formatting staff can type into a product description,
 * the way they'd type it in a chat: **bold**, *italic*, "- " bullets,
 * "1. " numbered items, "# " headings, and blank lines between paragraphs.
 *
 * It's parsed into plain data that templates render element by element --
 * never into an HTML string -- so nothing typed can become markup.
 */
export type RichInline = { text: string; bold?: true; italic?: true };
export type RichBlock =
  | { kind: "paragraph"; lines: RichInline[][] }
  | { kind: "heading"; content: RichInline[] }
  | { kind: "list"; ordered: boolean; items: RichInline[][] };

const HEADING = /^\s*#{1,6}\s+(.*)$/;
const BULLET = /^\s*[-*•]\s+(.*)$/;
const NUMBERED = /^\s*\d+[.)]\s+(.*)$/;
// Three marks (***x***) are bold and italic at once.
const BOLD = /(\*{3}|_{3}|\*\*|__)(?=\S)(.+?)(?<=\S)\1/g;
// A single * or _ only counts at word edges, so "5 * 3" and "size_large" stay as typed.
const ITALIC = /(^|[\s(])([*_])(?=[^\s*_])([^*_]*?[^\s*_])\2(?=[\s.,;:!?)]|$)/g;

export function parseRichText(text: string): RichBlock[] {
  const blocks: RichBlock[] = [];
  let current: RichBlock | null = null;

  for (const line of text.replace(/\r\n?/g, "\n").split("\n")) {
    if (!line.trim()) {
      current = null;
      continue;
    }
    const heading = HEADING.exec(line);
    const bullet = BULLET.exec(line);
    const numbered = bullet ? null : NUMBERED.exec(line);

    if (heading) {
      blocks.push({ kind: "heading", content: parseInline(heading[1]!.trim()) });
      current = null;
    } else if (bullet || numbered) {
      const ordered = Boolean(numbered);
      const item = parseInline((bullet ?? numbered)![1]!.trim());
      if (current?.kind === "list" && current.ordered === ordered) {
        current.items.push(item);
      } else {
        current = { kind: "list", ordered, items: [item] };
        blocks.push(current);
      }
    } else if (current?.kind === "paragraph") {
      current.lines.push(parseInline(line.trim()));
    } else {
      current = { kind: "paragraph", lines: [parseInline(line.trim())] };
      blocks.push(current);
    }
  }
  return blocks;
}

function parseInline(text: string): RichInline[] {
  const parts: RichInline[] = [];
  let last = 0;
  for (const match of text.matchAll(BOLD)) {
    parts.push(...parseItalic(text.slice(last, match.index), false));
    parts.push(
      ...(match[1]!.length === 3 ? [styled(match[2]!, true, true)] : parseItalic(match[2]!, true)),
    );
    last = match.index + match[0].length;
  }
  parts.push(...parseItalic(text.slice(last), false));
  return parts;
}

function parseItalic(text: string, bold: boolean): RichInline[] {
  const parts: RichInline[] = [];
  let last = 0;
  for (const match of text.matchAll(ITALIC)) {
    const start = match.index + match[1]!.length;
    parts.push(styled(text.slice(last, start), bold, false));
    parts.push(styled(match[3]!, bold, true));
    last = match.index + match[0].length;
  }
  parts.push(styled(text.slice(last), bold, false));
  return parts.filter((part) => part.text);
}

function styled(text: string, bold: boolean, italic: boolean): RichInline {
  return { text, ...(bold && { bold: true }), ...(italic && { italic: true }) };
}

/** The words alone, on one line: for search results, Google, and feeds. */
export function richTextToPlain(text: string): string {
  return parseRichText(text)
    .flatMap((block) =>
      block.kind === "paragraph"
        ? block.lines
        : block.kind === "list"
          ? block.items
          : [block.content],
    )
    .map((line) => line.map((part) => part.text).join(""))
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
}
