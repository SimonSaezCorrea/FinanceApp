import { HelpContentError, parseHelpPage, type HelpPage } from "./parse";
import { HELP_LANGUAGES, HELP_SCREENS, HELP_SECTIONS, type HelpTarget } from "./sections";

/**
 * Spec 043 — every page of the guide, checked as a set (FR-021): each section in both languages,
 * the same headings in both, every screenshot with its four variants and its size, every `help:`
 * link and every screen's anchor pointing at something that exists, no orphan screenshot. Any
 * failure throws naming the file, which stops `pnpm test` and the public site's build.
 */

export const SHOT_VARIANTS = [
  "desktop-light",
  "desktop-dark",
  "phone-light",
  "phone-dark",
] as const;

export interface ShotIndex {
  /** Every screenshot file, as `shots/<section>/<name>/<variant>.webp` (any prefix is dropped). */
  files: string[];
  /** `shots/manifest.json`: the size of each screenshot. */
  manifest: Record<string, unknown>;
}

/** `../shots/a/b/desktop-light.webp` or an absolute path → `shots/a/b/desktop-light.webp`. */
export function shotPath(path: string): string {
  const normalized = path.replaceAll("\\", "/");
  const at = normalized.lastIndexOf("shots/");
  return at === -1 ? normalized : normalized.slice(at);
}

function hasAnchor(page: HelpPage, anchor: string | undefined): boolean {
  return anchor === undefined || page.anchors.some((a) => a.id === anchor);
}

function describeTarget(target: HelpTarget): string {
  return `help:${target.section}${target.anchor ? `#${target.anchor}` : ""}`;
}

export function buildHelpCatalog(
  files: { path: string; raw: string }[],
  shots: ShotIndex,
): HelpPage[] {
  const pages = files.map((f) => parseHelpPage(f.path, f.raw));
  const byKey = new Map<string, HelpPage>();
  for (const page of pages) {
    const key = `${page.section}/${page.lang}`;
    if (byKey.has(key)) throw new HelpContentError(page.file, "the page appears twice");
    byKey.set(key, page);
  }
  const get = (section: string, lang: string) => byKey.get(`${section}/${lang}`);

  for (const section of HELP_SECTIONS) {
    for (const lang of HELP_LANGUAGES) {
      if (!get(section.id, lang)) {
        throw new HelpContentError(`pages/${section.id}/${lang}.md`, "the page is missing");
      }
    }
    const [es, en] = HELP_LANGUAGES.map((lang) => get(section.id, lang)!) as [HelpPage, HelpPage];
    const ids = (p: HelpPage) => p.anchors.map((a) => a.id).join(",");
    if (ids(es) !== ids(en)) {
      throw new HelpContentError(
        `${es.file} / ${en.file}`,
        `both languages need the same headings in the same order (${ids(es)} vs ${ids(en)})`,
      );
    }
  }

  // Screenshots: what pages use must exist (four variants + size); what exists must be used.
  const existing = new Set(shots.files.map(shotPath));
  const used = new Set<string>();
  for (const page of pages) {
    for (const shot of page.shots) {
      used.add(shot.id);
      for (const variant of SHOT_VARIANTS) {
        const path = `shots/${shot.id}/${variant}.webp`;
        if (!existing.has(path)) {
          throw new HelpContentError(
            page.file,
            `screenshot file missing: ${path} (run pnpm help:shots)`,
          );
        }
      }
      if (!(shot.id in shots.manifest)) {
        throw new HelpContentError(
          page.file,
          `screenshot "${shot.id}" has no entry in shots/manifest.json (run pnpm help:shots)`,
        );
      }
    }
  }
  for (const path of existing) {
    const id = /^shots\/([^/]+\/[^/]+)\//.exec(path)?.[1];
    if (!id || !used.has(id)) {
      throw new HelpContentError(
        path.replace(/\/[^/]+$/, ""),
        "screenshot used by no page (delete it)",
      );
    }
  }
  for (const id of Object.keys(shots.manifest)) {
    if (!used.has(id)) {
      throw new HelpContentError("shots/manifest.json", `entry "${id}" is used by no page`);
    }
  }

  // Links between pages, and the anchors the app's "?" buttons open.
  for (const page of pages) {
    for (const link of page.links) {
      const target = get(link.section, page.lang);
      if (!target || !hasAnchor(target, link.anchor)) {
        throw new HelpContentError(page.file, `${describeTarget(link)} points at nothing`);
      }
    }
  }
  for (const [screen, target] of Object.entries(HELP_SCREENS)) {
    const anchor = "anchor" in target ? target.anchor : undefined;
    for (const lang of HELP_LANGUAGES) {
      const page = get(target.section, lang)!;
      if (!hasAnchor(page, anchor)) {
        throw new HelpContentError(
          page.file,
          `screen "${screen}" opens ${describeTarget(target)}, which is missing`,
        );
      }
    }
  }

  const order = (p: HelpPage) =>
    HELP_SECTIONS.findIndex((s) => s.id === p.section) * 2 + HELP_LANGUAGES.indexOf(p.lang);
  return [...pages].sort((a, b) => order(a) - order(b));
}
