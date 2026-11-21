import { type ReactNode, useCallback, useContext, useMemo, useState } from "react";

import { HELP_SCREENS, type HelpScreen, type HelpSectionId, type HelpTarget } from "@finance/help";

import { authApi } from "@finance/client";

import { AuthContext } from "../../auth/hooks/authContext";
import { HelpPanel } from "../components/HelpPanel";
import { HelpPanelContext, type HelpPanelValue } from "./helpPanelContext";

function toTarget(screen: HelpScreen | HelpTarget): HelpTarget {
  return typeof screen === "string" ? HELP_SCREENS[screen] : screen;
}

/**
 * Owns the guide's side panel for the whole signed-in shell: any "?" calls `openHelp`, the panel
 * opens over the current screen without navigating (FR-017), and the section is marked as seen —
 * locally at once, on the account in the background (FR-016b; a failed save lets the dot return).
 */
export function HelpPanelProvider({ children }: Readonly<{ children: ReactNode }>) {
  const user = useContext(AuthContext)?.user ?? null;
  const [stack, setStack] = useState<HelpTarget[]>([]);
  const [local, setLocal] = useState<ReadonlySet<string>>(() => new Set());

  const isSeen = useCallback(
    (section: HelpSectionId) => local.has(section) || (user?.helpSeen ?? []).includes(section),
    [local, user?.helpSeen],
  );

  const markSeen = useCallback(
    (section: HelpSectionId) => {
      if (local.has(section) || (user?.helpSeen ?? []).includes(section)) return;
      setLocal((prev) => new Set(prev).add(section));
      void authApi.markHelpSeen(section).catch(() => {
        setLocal((prev) => {
          const next = new Set(prev);
          next.delete(section);
          return next;
        });
      });
    },
    [local, user?.helpSeen],
  );

  const openHelp = useCallback(
    (screen: HelpScreen | HelpTarget) => {
      const target = toTarget(screen);
      setStack([target]);
      markSeen(target.section);
    },
    [markSeen],
  );

  const value = useMemo<HelpPanelValue>(
    () => ({ openHelp, isSeen, markSeen }),
    [openHelp, isSeen, markSeen],
  );

  return (
    <HelpPanelContext.Provider value={value}>
      {children}
      <HelpPanel
        stack={stack}
        onClose={() => setStack([])}
        onNavigate={(target) => {
          setStack((prev) => [...prev, target]);
          markSeen(target.section);
        }}
        onBack={() => setStack((prev) => prev.slice(0, -1))}
      />
    </HelpPanelContext.Provider>
  );
}
