import { parseHelpPage, type HelpPage } from "./parse";
import type { HelpLanguage, HelpSectionId } from "./sections";

/** The app's view of the guide: each page is its own small chunk, loaded when it opens. */
const LOADERS = import.meta.glob<string>("../pages/*/*.md", { query: "?raw", import: "default" });

export async function loadHelpPage(section: HelpSectionId, lang: HelpLanguage): Promise<HelpPage> {
  const path = `../pages/${section}/${lang}.md`;
  const load = LOADERS[path];
  if (!load) throw new Error(`Help page missing: pages/${section}/${lang}.md`);
  return parseHelpPage(path, await load());
}
