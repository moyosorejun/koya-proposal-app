// A deliberately small markdown reader for section bodies. It returns plain data
// (never HTML), so the web page and the PDF render it with their own components and
// nothing the model writes can inject markup or scripts.
//
// Supported: paragraphs, "- " / "* " bullet lists, "1. " numbered lists, "### " sub-headings,
// **bold**, and [Needs input: ...] markers (highlighted, A5).

export type Inline = { type: "text"; text: string } | { type: "bold"; text: string } | { type: "gap"; text: string };

export type Block =
  | { type: "paragraph"; inlines: Inline[] }
  | { type: "heading"; inlines: Inline[] }
  | { type: "list"; ordered: boolean; items: Inline[][] };

// Gap markers in any capitalisation, matching NEEDS_INPUT in lib/proposal/sections.ts.
const INLINE = /(\*\*[^*]+\*\*|\[\s*needs\s+input\s*:[^\]]*\])/gi;
const GAP_START = /^\[\s*needs\s+input\s*:/i;

export function parseInline(text: string): Inline[] {
  const out: Inline[] = [];
  for (const part of text.split(INLINE)) {
    if (!part) continue;
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) out.push({ type: "bold", text: part.slice(2, -2) });
    else if (GAP_START.test(part)) out.push({ type: "gap", text: part });
    else out.push({ type: "text", text: part });
  }
  return out;
}

const BULLET = /^\s*[-*•]\s+(.*)$/;
const NUMBERED = /^\s*\d+[.)]\s+(.*)$/;
const HEADING = /^\s*#{1,6}\s+(.*)$/;

export function parseMarkdown(source: string): Block[] {
  const blocks: Block[] = [];
  let paragraph: string[] = [];
  let list: { ordered: boolean; items: Inline[][] } | null = null;

  const flushParagraph = () => {
    if (paragraph.length) blocks.push({ type: "paragraph", inlines: parseInline(paragraph.join(" ")) });
    paragraph = [];
  };
  const flushList = () => {
    if (list) blocks.push({ type: "list", ...list });
    list = null;
  };

  for (const raw of source.replace(/\r\n?/g, "\n").split("\n")) {
    const line = raw.trimEnd();
    if (!line.trim()) {
      flushParagraph();
      flushList();
      continue;
    }
    const heading = line.match(HEADING);
    const bullet = line.match(BULLET);
    const numbered = line.match(NUMBERED);
    if (heading) {
      flushParagraph();
      flushList();
      blocks.push({ type: "heading", inlines: parseInline(heading[1]) });
    } else if (bullet || numbered) {
      flushParagraph();
      const ordered = Boolean(numbered && !bullet);
      const content = (bullet ?? numbered)![1];
      if (!list || list.ordered !== ordered) {
        flushList();
        list = { ordered, items: [] };
      }
      list.items.push(parseInline(content));
    } else if (list && /^\s{2,}/.test(raw)) {
      // An indented line continues the last list item.
      const last = list.items[list.items.length - 1];
      last.push({ type: "text", text: ` ${line.trim()}` });
    } else {
      flushList();
      paragraph.push(line.trim());
    }
  }
  flushParagraph();
  flushList();
  return blocks;
}
