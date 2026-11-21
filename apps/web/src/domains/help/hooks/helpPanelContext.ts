import { createContext, useContext } from "react";

import type { HelpScreen, HelpSectionId, HelpTarget } from "@finance/help";

/**
 * The usage guide's side panel (spec 043), in a module of its own (same reason as `authContext`):
 * imports nothing that changes, so a hot reload keeps the context.
 */
export interface HelpPanelValue {
  /** Opens the guide of a screen, at its anchor, over the current page (the URL doesn't change). */
  openHelp: (screen: HelpScreen | HelpTarget) => void;
  /** Whether the person already opened this section's guide (on the account, or just now). */
  isSeen: (section: HelpSectionId) => boolean;
  /** Remembers it on the account; optimistic, never blocks opening the guide. */
  markSeen: (section: HelpSectionId) => void;
}

export const HelpPanelContext = createContext<HelpPanelValue | null>(null);

/** Outside the shell (a route rendered alone in a test) the "?" renders and does nothing. */
const INERT: HelpPanelValue = {
  openHelp: () => undefined,
  isSeen: () => true,
  markSeen: () => undefined,
};

export function useHelpPanel(): HelpPanelValue {
  return useContext(HelpPanelContext) ?? INERT;
}
