import type { HelpLanguage, HelpTarget } from "@finance/help";

/** The guide's language for the app's language (Spanish unless the app is in English). */
export function helpLanguage(appLanguage: string | undefined): HelpLanguage {
  return appLanguage?.startsWith("en") ? "en" : "es";
}

/** Where `help:<section>#<anchor>` leads inside the app: the "Cómo usar mifik" page. */
export function appHelpHref(target: HelpTarget): string {
  return `/help/${target.section}${target.anchor ? `#${target.anchor}` : ""}`;
}

/** Reads the `data-help-link` the renderer puts on every `help:` link (`section#anchor`). */
export function parseHelpLink(value: string): HelpTarget {
  const [section, anchor] = value.split("#");
  return anchor
    ? { section: section as HelpTarget["section"], anchor }
    : { section: section as HelpTarget["section"] };
}
