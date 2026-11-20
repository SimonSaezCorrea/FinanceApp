import { support } from "@finance/contracts";

/**
 * The "section" technical datum (specs/042 R4): the route without query or hash, lower-cased,
 * every segment that isn't a plain word (an id, a number) replaced by `:id`. So nothing that
 * could be an amount, an account number or an id travels in it — the contract refuses the rest.
 */
export function sectionOf(path: string): string {
  const pathname = path.split(/[?#]/)[0] ?? "/";
  const segments = pathname
    .split("/")
    .filter((s) => s !== "")
    .map((s) => s.toLowerCase())
    .map((s) => (/^[a-z][a-z-]*$/.test(s) ? s : ":id"));
  const section = `/${segments.join("/")}`.slice(0, 120);
  return support.SUPPORT_SECTION_PATTERN.test(section) ? section : "/";
}

export interface ReportedError {
  kind: support.SupportErrorKind;
  code?: string;
}

/**
 * `/support?nuevo=1&tipo=BUG_REPORT&origen=<kind>&codigo=<code>&seccion=<section>` — a plain
 * address, so the crash screen can use a full navigation (the router may be what broke).
 */
export function reportErrorHref(error: ReportedError, path: string): string {
  const params = new URLSearchParams({ nuevo: "1", tipo: "BUG_REPORT", origen: error.kind });
  if (error.code && support.SUPPORT_ERROR_CODE_PATTERN.test(error.code)) {
    params.set("codigo", error.code);
  }
  params.set("seccion", sectionOf(path));
  return `/support?${params.toString()}`;
}
