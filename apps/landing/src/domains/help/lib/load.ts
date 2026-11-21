import { helpCatalog } from "@finance/help/site";
import {
  helpSection,
  renderHelpBody,
  shotSources,
  type HelpPage,
  type HelpSectionId,
  type HelpTarget,
} from "@finance/help/render";

import { type Language, pagePath } from "../../../lib/language";

/**
 * Spec 043 — the usage guide on the public site. Every page comes from `@finance/help`, verified
 * as a set: incomplete content (a missing translation, a missing screenshot) stops the build naming
 * the file, so it never reaches production half done.
 */
let cache: HelpPage[] | null = null;

export function helpPages(): HelpPage[] {
  cache ??= helpCatalog();
  return cache;
}

export function helpPageOf(section: HelpSectionId, lang: Language): HelpPage {
  const page = helpPages().find((p) => p.section === section && p.lang === lang);
  if (!page) throw new Error(`Help page missing: ${section}/${lang}`);
  return page;
}

/** `/es/ayuda/cuotas/`, `/en/help/installments/#create`. */
export function helpPath(lang: Language, section: HelpSectionId, anchor?: string): string {
  return `${pagePath(lang, "help")}${helpSection(section).slug[lang]}/${anchor ? `#${anchor}` : ""}`;
}

/** The body as HTML: the same renderer as the app, with `help:` links to the site's pages. */
export function helpBodyHtml(page: HelpPage): string {
  return renderHelpBody(page, {
    linkHref: (target: HelpTarget) => helpPath(page.lang, target.section, target.anchor),
    shot: shotSources,
  });
}
