/**
 * Spec 043 — the sections of the usage guide (Guía de uso de mifik), one per app section, in the
 * order of the navigation. Zod-free so the guide package and small pages can import it; the API
 * validates `POST /auth/me/help/seen` against it.
 */
export const HELP_SECTION_IDS = [
  "dashboard",
  "accounts",
  "transactions",
  "import",
  "installments",
  "debts",
  "recurring",
  "savings",
  "exchange-rates",
  "custom-fields",
  "templates",
  "profile",
  "support",
] as const;

export type HelpSectionId = (typeof HELP_SECTION_IDS)[number];

export function isHelpSectionId(value: unknown): value is HelpSectionId {
  return typeof value === "string" && (HELP_SECTION_IDS as readonly string[]).includes(value);
}
