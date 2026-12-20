import { Lexer, type Token, type Tokens } from "marked";

import { isHelpSectionId } from "@finance/contracts/help-sections";

import { HELP_LANGUAGES, type HelpLanguage, type HelpSectionId, type HelpTarget } from "./sections";

/**
 * Spec 043 — one page of the usage guide, as data. A page is `pages/<section>/<lang>.md`:
 *
 *   ---
 *   title: Cuotas
 *   description: One line, at most 160 characters.
 *   ---
 *
 *   ## Para qué sirve {#purpose}      the five `##`, in this order, with these ids
 *   ## Qué ves {#overview}
 *   ## Cómo se hace {#how}
 *   ### Crear un plan {#create}       every `###` carries its own id, the same in both languages
 *   ## Conviene saber {#good-to-know}
 *   ## Relacionado {#related}
 *
 * A screenshot is `![alt text](shot:<section>/<name>)` and a link to another page is
 * `[text](help:<section>#<anchor>)`. Anything else that could break the page (another image, an
 * unknown protocol, raw HTML, an `#` title, a heading without an id) is an error naming the file,
 * so broken content stops the build instead of being published.
 */

export const PAGE_SECTIONS = ["purpose", "overview", "how", "good-to-know", "related"] as const;

const ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const HEADING_ID = /^(.*?)\s*\{#([^}]*)\}\s*$/;
const SHOT = /^shot:([a-z0-9-]+\/[a-z0-9-]+)$/;
const HELP_LINK = /^help:([a-z0-9-]+)(?:#([a-z0-9-]+))?$/;
const EXTERNAL = /^(https:\/\/|mailto:)/;
const DESCRIPTION_MAX = 160;

export interface HelpAnchor {
  id: string;
  title: string;
  level: 2 | 3;
}

export interface HelpShotRef {
  id: string;
  alt: string;
}

/** A heading token with the id its `{#id}` gave it. */
export type HelpHeading = Tokens.Heading & { id: string };

export interface HelpPage {
  section: HelpSectionId;
  lang: HelpLanguage;
  /** The path it was read from (`pages/<section>/<lang>.md`), for error messages. */
  file: string;
  title: string;
  description: string;
  anchors: HelpAnchor[];
  /** The parsed body (marked tokens, headings with their ids); rendered by `renderHelpBody`. */
  body: Token[];
  shots: HelpShotRef[];
  links: HelpTarget[];
}

export class HelpContentError extends Error {
  constructor(file: string, message: string) {
    super(`Help page "${file}": ${message}`);
    this.name = "HelpContentError";
  }
}

/** The section and language a file path names, or an error naming it. */
export function locatePage(path: string): {
  section: HelpSectionId;
  lang: HelpLanguage;
  file: string;
} {
  const match = /(?:^|\/)pages\/([^/]+)\/([^/]+)\.md$/.exec(path);
  const file = match ? `pages/${match[1]}/${match[2]}.md` : path;
  if (!match) throw new HelpContentError(path, "expected pages/<section>/<lang>.md");
  const [, section, lang] = match;
  if (!isHelpSectionId(section)) throw new HelpContentError(file, `unknown section "${section}"`);
  if (!(HELP_LANGUAGES as readonly string[]).includes(lang!)) {
    throw new HelpContentError(file, `unknown language "${lang}"`);
  }
  return { section, lang: lang as HelpLanguage, file };
}

function frontmatter(file: string, raw: string): { meta: Record<string, string>; rest: string } {
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(raw);
  if (!match) throw new HelpContentError(file, "missing frontmatter (--- title / description ---)");
  const meta: Record<string, string> = {};
  for (const line of match[1]!.split(/\r?\n/)) {
    if (!line.trim()) continue;
    // `key: value`, split at the first colon (no pattern that backtracks over the value).
    const colon = line.indexOf(":");
    const key = colon > 0 ? line.slice(0, colon) : "";
    if (!/^[a-zA-Z]+$/.test(key))
      throw new HelpContentError(file, `unreadable frontmatter line "${line}"`);
    meta[key] = line
      .slice(colon + 1)
      .trim()
      .replace(/^"(.*)"$/, "$1");
  }
  return { meta, rest: raw.slice(match[0].length) };
}

/** Every token below `tokens`, depth first (inline tokens, list items, table cells). */
function* walk(tokens: readonly Token[]): Generator<Token> {
  for (const token of tokens) {
    yield token;
    const t = token as Token & {
      tokens?: Token[];
      items?: Token[];
      header?: { tokens: Token[] }[];
      rows?: { tokens: Token[] }[][];
    };
    if (t.tokens) yield* walk(t.tokens);
    if (t.items) yield* walk(t.items);
    if (t.header) for (const cell of t.header) yield* walk(cell.tokens);
    if (t.rows) for (const row of t.rows) for (const cell of row) yield* walk(cell.tokens);
  }
}

/** Parses one page and checks its own rules (the set-wide rules live in the catalog). */
export function parseHelpPage(path: string, raw: string): HelpPage {
  const { section, lang, file } = locatePage(path);
  const { meta, rest } = frontmatter(file, raw);
  const title = meta.title ?? "";
  const description = meta.description ?? "";
  if (!title) throw new HelpContentError(file, "empty title");
  if (!description) throw new HelpContentError(file, "empty description");
  if (description.length > DESCRIPTION_MAX) {
    throw new HelpContentError(file, `description longer than ${DESCRIPTION_MAX} characters`);
  }

  const body = new Lexer({ gfm: true }).lex(rest);
  const anchors: HelpAnchor[] = [];
  const seen = new Set<string>();
  for (const token of body) {
    if (token.type !== "heading") continue;
    const heading = token as Tokens.Heading;
    if (heading.depth !== 2 && heading.depth !== 3) {
      throw new HelpContentError(file, `only ## and ### headings are allowed ("${heading.text}")`);
    }
    const match = HEADING_ID.exec(heading.text);
    if (!match || !ID.test(match[2]!)) {
      throw new HelpContentError(file, `heading "${heading.text}" needs an id like {#kebab-case}`);
    }
    const [, text, id] = match as unknown as [string, string, string];
    if (seen.has(id)) throw new HelpContentError(file, `repeated heading id "${id}"`);
    seen.add(id);
    heading.text = text;
    heading.tokens = Lexer.lexInline(text);
    (heading as HelpHeading).id = id;
    anchors.push({ id, title: text, level: heading.depth });
  }

  const sections = anchors.filter((a) => a.level === 2).map((a) => a.id);
  if (sections.join() !== PAGE_SECTIONS.join()) {
    throw new HelpContentError(
      file,
      `the ## sections must be ${PAGE_SECTIONS.map((s) => `{#${s}}`).join(", ")} in this order (found ${sections.join(", ") || "none"})`,
    );
  }

  const shots: HelpShotRef[] = [];
  const links: HelpTarget[] = [];
  for (const token of walk(body)) {
    if (token.type === "html") throw new HelpContentError(file, "raw HTML is not allowed");
    if (token.type === "image") {
      const image = token as Tokens.Image;
      const shot = SHOT.exec(image.href);
      if (!shot) {
        throw new HelpContentError(file, `images must be shot:<section>/<name> ("${image.href}")`);
      }
      if (!image.text.trim()) throw new HelpContentError(file, `shot "${shot[1]}" has no alt text`);
      shots.push({ id: shot[1]!, alt: image.text.trim() });
    }
    if (token.type === "link") {
      const link = token as Tokens.Link;
      const help = HELP_LINK.exec(link.href);
      if (help) {
        if (!isHelpSectionId(help[1])) {
          throw new HelpContentError(file, `link to an unknown section "${link.href}"`);
        }
        links.push(help[2] ? { section: help[1], anchor: help[2] } : { section: help[1] });
      } else if (!EXTERNAL.test(link.href)) {
        throw new HelpContentError(file, `links must be help:, https: or mailto: ("${link.href}")`);
      }
    }
  }

  return { section, lang, file, title, description, anchors, body, shots, links };
}
