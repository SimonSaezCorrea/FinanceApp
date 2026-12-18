import type { HelpPage } from "@finance/help/render";
import type { HelpSectionId } from "@finance/help";

/** Search INSIDE the guides: every block of text of a page, filed under the heading it sits in. */
export interface HelpHit {
  section: HelpSectionId;
  anchor: string;
  heading: string;
  snippet: string;
}

interface Tok {
  type: string;
  text?: string;
  depth?: number;
  id?: string;
  tokens?: Tok[];
  items?: Tok[];
}

export const plain = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();

function textOf(token: Tok): string {
  if (token.items) return token.items.map(textOf).join(" ");
  if (token.tokens) return token.tokens.map(textOf).join("");
  return token.text ?? "";
}

interface Block {
  section: HelpSectionId;
  anchor: string;
  heading: string;
  text: string;
}

/** The blocks of every loaded page, in reading order (pure; built once per set of pages). */
export function buildIndex(pages: readonly HelpPage[]): Block[] {
  const blocks: Block[] = [];
  for (const page of pages) {
    let anchor = page.anchors[0]?.id ?? "purpose";
    let heading = page.anchors[0]?.title ?? page.title;
    for (const raw of page.body as unknown as Tok[]) {
      if (raw.type === "heading" && raw.id) {
        anchor = raw.id;
        heading = textOf(raw);
        continue;
      }
      const text = textOf(raw).replace(/\s+/g, " ").trim();
      if (text && raw.type !== "space")
        blocks.push({ section: page.section, anchor, heading, text });
    }
  }
  return blocks;
}

/** Blocks containing every word of the query (accents and case ignored), a snippet around it. */
export function searchBlocks(blocks: readonly Block[], query: string, limit = 8): HelpHit[] {
  const words = plain(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const hits: HelpHit[] = [];
  const seen = new Set<string>();
  for (const b of blocks) {
    const hay = plain(b.text);
    if (!words.every((w) => hay.includes(w))) continue;
    const key = `${b.section}#${b.anchor}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const at = Math.max(0, hay.indexOf(words[0]!) - 40);
    const piece = b.text.slice(at, at + 120).trim();
    hits.push({
      section: b.section,
      anchor: b.anchor,
      heading: b.heading,
      snippet: `${at > 0 ? "…" : ""}${piece}${at + 120 < b.text.length ? "…" : ""}`,
    });
    if (hits.length >= limit) break;
  }
  return hits;
}
