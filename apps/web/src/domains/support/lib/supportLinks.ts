import { support } from "@finance/contracts";

import type { ReportedError } from "../../../shared/lib/supportReport";

export { reportErrorHref, sectionOf, type ReportedError } from "../../../shared/lib/supportReport";

/** What `/support` opens with when it comes from "Reportar este error". */
export interface SupportPrefill {
  type: support.SupportMessageType;
  error?: ReportedError;
  section?: string;
}

/** Reads those parameters once, keeping only what passes the contract's rules. */
export function prefillFromParams(params: URLSearchParams): SupportPrefill | null {
  const type = support.supportMessageType.safeParse(params.get("tipo"));
  if (!type.success) return null;
  const prefill: SupportPrefill = { type: type.data };
  const kind = support.supportErrorKind.safeParse(params.get("origen"));
  if (kind.success) {
    const code = params.get("codigo");
    prefill.error = {
      kind: kind.data,
      ...(code && support.SUPPORT_ERROR_CODE_PATTERN.test(code) ? { code } : {}),
    };
  }
  const section = params.get("seccion");
  if (section && section.length <= 120 && support.SUPPORT_SECTION_PATTERN.test(section)) {
    prefill.section = section;
  }
  return prefill;
}

export const SUPPORT_PREFILL_PARAMS = ["nuevo", "tipo", "origen", "codigo", "seccion"] as const;
