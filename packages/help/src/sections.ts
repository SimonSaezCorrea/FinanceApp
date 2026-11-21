import {
  HELP_SECTION_IDS,
  isHelpSectionId,
  type HelpSectionId,
} from "@finance/contracts/help-sections";

import { HELP_INDEX_SLUG, HELP_SLUGS } from "../slugs.mjs";

export { HELP_INDEX_SLUG };

/**
 * Spec 043 — the registry of the usage guide: one section per app section, in the order of the
 * navigation, and the screens a "?" button can open (each pointing at a section and, optionally, an
 * anchor inside its page). This module is the light entry of `@finance/help`: no Markdown parser and
 * no screenshot URLs, so the app shell can import it without growing its first load.
 */

export { HELP_SECTION_IDS, isHelpSectionId, type HelpSectionId };

export const HELP_LANGUAGES = ["es", "en"] as const;
export type HelpLanguage = (typeof HELP_LANGUAGES)[number];

export type HelpGroup =
  "main" | "money" | "commitments" | "goals" | "indicators" | "settings" | "account";

export interface HelpSection {
  id: HelpSectionId;
  group: HelpGroup;
  /** Where "Go to the section" leads in the app. */
  appPath: string;
  /** The URL segment of its page on the public site, per language. */
  slug: Record<HelpLanguage, string>;
}

export const HELP_SECTIONS: readonly HelpSection[] = [
  { id: "dashboard", group: "main", appPath: "/", slug: HELP_SLUGS["dashboard"] },
  { id: "accounts", group: "money", appPath: "/accounts", slug: HELP_SLUGS["accounts"] },
  {
    id: "transactions",
    group: "money",
    appPath: "/transactions",
    slug: HELP_SLUGS["transactions"],
  },
  { id: "import", group: "money", appPath: "/import", slug: HELP_SLUGS["import"] },
  {
    id: "installments",
    group: "commitments",
    appPath: "/installments",
    slug: HELP_SLUGS["installments"],
  },
  { id: "debts", group: "commitments", appPath: "/debts", slug: HELP_SLUGS["debts"] },
  {
    id: "recurring",
    group: "commitments",
    appPath: "/recurring",
    slug: HELP_SLUGS["recurring"],
  },
  { id: "savings", group: "goals", appPath: "/savings", slug: HELP_SLUGS["savings"] },
  {
    id: "exchange-rates",
    group: "indicators",
    appPath: "/exchange-rates",
    slug: HELP_SLUGS["exchange-rates"],
  },
  {
    id: "custom-fields",
    group: "settings",
    appPath: "/custom-fields",
    slug: HELP_SLUGS["custom-fields"],
  },
  {
    id: "templates",
    group: "settings",
    appPath: "/templates",
    slug: HELP_SLUGS["templates"],
  },
  { id: "profile", group: "account", appPath: "/profile", slug: HELP_SLUGS["profile"] },
  {
    id: "support",
    group: "account",
    appPath: "/support",
    slug: HELP_SLUGS["support"],
  },
];

/** Every screen with a "?" and where its guide opens. */
export const HELP_SCREENS = {
  dashboard: { section: "dashboard" },
  "dashboard.wallet": { section: "dashboard", anchor: "wallet" },
  accounts: { section: "accounts" },
  "accounts.detail.movements": { section: "accounts", anchor: "movements" },
  "accounts.detail.billing": { section: "accounts", anchor: "billing" },
  "accounts.detail.cards": { section: "accounts", anchor: "cards" },
  "accounts.edit": { section: "accounts", anchor: "edit" },
  transactions: { section: "transactions" },
  import: { section: "import" },
  installments: { section: "installments" },
  debts: { section: "debts" },
  recurring: { section: "recurring" },
  savings: { section: "savings" },
  "exchange-rates": { section: "exchange-rates" },
  "custom-fields": { section: "custom-fields" },
  "custom-fields.detail": { section: "custom-fields", anchor: "detail" },
  templates: { section: "templates" },
  profile: { section: "profile" },
  "profile.personal": { section: "profile", anchor: "personal" },
  "profile.security": { section: "profile", anchor: "security" },
  "profile.preferences": { section: "profile", anchor: "preferences" },
  "profile.privacy": { section: "profile", anchor: "privacy" },
  support: { section: "support" },
} as const satisfies Record<string, { section: HelpSectionId; anchor?: string }>;

export type HelpScreen = keyof typeof HELP_SCREENS;

export interface HelpTarget {
  section: HelpSectionId;
  anchor?: string;
}

export function helpSection(id: HelpSectionId): HelpSection {
  const found = HELP_SECTIONS.find((s) => s.id === id);
  if (!found) throw new Error(`Unknown help section "${id}"`);
  return found;
}

/** Where a screen's "?" opens. */
export function sectionOf(screen: HelpScreen): HelpTarget {
  return HELP_SCREENS[screen];
}

/** The section a public-site slug names in a language, or null. */
export function sectionBySlug(lang: HelpLanguage, slug: string): HelpSection | null {
  return HELP_SECTIONS.find((s) => s.slug[lang] === slug) ?? null;
}

/** The sections before and after one, in navigation order (null at either end). */
export function neighbours(id: HelpSectionId): {
  previous: HelpSection | null;
  next: HelpSection | null;
} {
  const i = HELP_SECTIONS.findIndex((s) => s.id === id);
  return { previous: HELP_SECTIONS[i - 1] ?? null, next: HELP_SECTIONS[i + 1] ?? null };
}

/** The sections grouped as the navigation groups them, in order. */
export function sectionsByGroup(): { group: HelpGroup; sections: HelpSection[] }[] {
  const groups: { group: HelpGroup; sections: HelpSection[] }[] = [];
  for (const section of HELP_SECTIONS) {
    const last = groups[groups.length - 1];
    if (last && last.group === section.group) last.sections.push(section);
    else groups.push({ group: section.group, sections: [section] });
  }
  return groups;
}
