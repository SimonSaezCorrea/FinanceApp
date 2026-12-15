import { describe, expect, it } from "vitest";

import { HELP_SCREENS, HELP_SECTIONS } from "@finance/help";

import { NAV_DESTINATIONS } from "../../app/AppLayout";

/**
 * Spec 043 (FR-001/FR-021): every screen with a guide has its "?" somewhere in the app, and every
 * destination of the navigation has a guide — a new section without one fails here.
 */
const SOURCES = import.meta.glob<string>(["/src/**/*.tsx", "!/src/**/*.test.tsx"], {
  eager: true,
  query: "?raw",
  import: "default",
});
const code = Object.values(SOURCES).join("\n");

/** Destinations that are not a section of the app with its own guide. */
export const HELP_EXCLUDED_NAV = ["/whats-new", "/help", "/categories"]; // /categories: its guide with screenshots is a follow-up (specs/044)

describe("usage-guide coverage", () => {
  it.each(Object.keys(HELP_SCREENS))("screen %s has its ? in the app", (screen) => {
    const detailTab = /^accounts\.detail\.(movements|billing|cards)$/.test(screen);
    const found = detailTab
      ? code.includes("`accounts.detail.${activeTab}`")
      : code.includes(`"${screen}"`);
    expect(found).toBe(true);
  });

  it("gives every navigation destination a guide", () => {
    const withGuide = new Set(HELP_SECTIONS.map((s) => s.appPath));
    const missing = NAV_DESTINATIONS.filter(
      (to) => !withGuide.has(to) && !HELP_EXCLUDED_NAV.includes(to),
    );
    expect(missing).toEqual([]);
  });
});
