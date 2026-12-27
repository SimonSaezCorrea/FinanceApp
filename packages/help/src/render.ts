import { Marked, Renderer, type Token, type Tokens } from "marked";

import type { HelpHeading, HelpPage } from "./parse";
import type { HelpTarget } from "./sections";

/**
 * Spec 043 — the ONE renderer of a guide page, used by the public site and the app alike: only the
 * `help:` hrefs differ between them (`linkHref`), so the two can never say different things (SC-003).
 */

export interface ShotSize {
  width: number;
  height: number;
}

export interface ShotSources {
  light: { desktop: string; phone: string };
  dark: { desktop: string; phone: string };
  size: { desktop: ShotSize; phone: ShotSize };
}

export interface RenderOptions {
  /** Where `help:<section>#<anchor>` leads on this surface. */
  linkHref(target: HelpTarget): string;
  /** The URLs and sizes of a screenshot. */
  shot(id: string): ShotSources;
}

/** The phone screenshot is used up to the app's phone breakpoint (`sm` − 1). */
export const PHONE_MEDIA = "(max-width: 639px)";

const ENTITIES: Record<string, string> = { "&": "&amp;", '"': "&quot;", "<": "&lt;", ">": "&gt;" };

function attr(value: string): string {
  return value.replace(/[&"<>]/g, (char) => ENTITIES[char]!);
}

function picture(theme: "light" | "dark", sources: ShotSources, alt: string): string {
  const urls = sources[theme];
  const { desktop, phone } = sources.size;
  return (
    `<picture class="help-shot__${theme}">` +
    `<source media="${PHONE_MEDIA}" srcset="${attr(urls.phone)}" width="${Number(phone.width)}" height="${Number(phone.height)}">` +
    `<img src="${attr(urls.desktop)}" width="${Number(desktop.width)}" height="${Number(desktop.height)}" alt="${attr(alt)}" loading="lazy" decoding="async">` +
    `</picture>`
  );
}

/** The figure of one screenshot: a light and a dark picture, CSS hides the other theme's. */
export function shotFigure(sources: ShotSources, alt: string): string {
  return `<figure class="help-shot">${picture("light", sources, alt)}${picture("dark", sources, alt)}</figure>\n`;
}

/** The page's own screenshots say what they show in a visible caption (the alt text). */
function withCaption(figure: string, alt: string): string {
  return alt
    ? figure.replace("</figure>", `<figcaption>${attr(alt)}</figcaption></figure>`)
    : figure;
}

function shotOf(token: Token): { id: string; alt: string } | null {
  if (token.type !== "image") return null;
  const image = token as Tokens.Image;
  const match = /^shot:(.+)$/.exec(image.href);
  return match ? { id: match[1]!, alt: image.text.trim() } : null;
}

/** The body of a page as HTML (headings with their ids, shots as figures, help: links resolved). */
export function renderHelpBody(page: HelpPage, options: RenderOptions): string {
  const renderer = new Renderer();
  renderer.heading = function (token) {
    const id = (token as HelpHeading).id;
    const inner = this.parser.parseInline(token.tokens);
    return `<h${token.depth}${id ? ` id="${attr(id)}"` : ""}>${inner}</h${token.depth}>\n`;
  };
  renderer.paragraph = function (token) {
    // A paragraph holding nothing but a screenshot becomes the figure itself (no <p> around it).
    const content = token.tokens.filter((t) => !(t.type === "text" && !t.raw.trim()));
    const shot = content.length === 1 ? shotOf(content[0]!) : null;
    if (shot) return withCaption(shotFigure(options.shot(shot.id), shot.alt), shot.alt);
    return `<p>${this.parser.parseInline(token.tokens)}</p>\n`;
  };
  renderer.image = function (token) {
    const shot = shotOf(token);
    if (!shot) return "";
    return withCaption(shotFigure(options.shot(shot.id), shot.alt), shot.alt);
  };
  renderer.link = function (token) {
    const inner = this.parser.parseInline(token.tokens);
    const help = /^help:([a-z0-9-]+)(?:#([a-z0-9-]+))?$/.exec(token.href);
    if (help) {
      const target: HelpTarget = help[2]
        ? { section: help[1] as HelpTarget["section"], anchor: help[2] }
        : { section: help[1] as HelpTarget["section"] };
      const href = options.linkHref(target);
      return `<a href="${attr(href)}" data-help-link="${attr(help[1]!)}${help[2] ? `#${attr(help[2])}` : ""}">${inner}</a>`;
    }
    return `<a href="${attr(token.href)}" target="_blank" rel="noopener noreferrer">${inner}</a>`;
  };
  renderer.html = function () {
    return "";
  };

  const marked = new Marked({ gfm: true, renderer });
  const html = (tokens: Token[]) => marked.parser(structuredClone(tokens)) as string;

  // Structure for the stylesheet: every `##` opens a <section>, and in "Cómo se hace" each `###`
  // opens its own <div class="help-topic"> (a step card). Same HTML on the site and in the app.
  const isHeading = (t: Token, depth: number) =>
    t.type === "heading" && (t as Tokens.Heading).depth === depth;
  const groups = (tokens: Token[], depth: number): { head: Token | null; rest: Token[] }[] => {
    const out: { head: Token | null; rest: Token[] }[] = [{ head: null, rest: [] }];
    for (const t of tokens) {
      if (isHeading(t, depth)) out.push({ head: t, rest: [] });
      else out[out.length - 1]!.rest.push(t);
    }
    return out;
  };

  return groups(page.body, 2)
    .map(({ head, rest }) => {
      if (!head) return html(rest);
      const id = (head as HelpHeading).id;
      const inner =
        id === "how"
          ? groups(rest, 3)
              .map((g) =>
                g.head
                  ? `<div class="help-topic">${html([g.head, ...g.rest])}</div>\n`
                  : html(g.rest),
              )
              .join("")
          : html(rest);
      return `<section class="help-section help-section--${attr(id)}">${html([head])}${inner}</section>\n`;
    })
    .join("");
}
