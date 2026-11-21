import { buildHelpCatalog } from "./catalog";
import type { HelpPage } from "./parse";
import { shotFiles, shotManifest } from "./shots";

/** The public site's view of the guide: every page at build time, checked as a set. */
const RAW = import.meta.glob<string>("../pages/*/*.md", {
  eager: true,
  query: "?raw",
  import: "default",
});

export function helpFiles(): { path: string; raw: string }[] {
  return Object.entries(RAW).map(([path, raw]) => ({ path, raw }));
}

/** Every page, verified (throws naming the file when the content is incomplete). */
export function helpCatalog(): HelpPage[] {
  return buildHelpCatalog(helpFiles(), { files: shotFiles(), manifest: shotManifest() });
}
