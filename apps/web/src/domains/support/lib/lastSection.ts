import { sectionOf } from "../../../shared/lib/supportReport";

/**
 * Where the person was before opening "Ayuda y sugerencias" (specs/042): the app's shell records
 * every route it shows except `/support` itself, so a message written from the sidebar carries
 * the section it is probably about. In memory only — a reload starts at "/".
 */
let last = "/";

export function rememberSection(path: string): void {
  if (path.startsWith("/support")) return;
  last = sectionOf(path);
}

export function lastSection(): string {
  return last;
}
