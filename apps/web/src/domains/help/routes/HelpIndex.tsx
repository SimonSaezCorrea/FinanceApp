import { useTranslation } from "react-i18next";
import { NavLink } from "react-router";

import { sectionsByGroup } from "@finance/help";
import { cn } from "@finance/ui/src/shared/lib/cn";

import { useHelpPanel } from "../hooks/helpPanelContext";

/** The sections of the guide, grouped as the navigation groups them (spec 043). */
export function HelpIndex({ compact = false }: Readonly<{ compact?: boolean }>) {
  const { t } = useTranslation();
  const { isSeen } = useHelpPanel();
  return (
    <nav aria-label={t("help.title")} className="flex flex-col gap-4">
      {sectionsByGroup().map(({ group, sections }) => (
        <div key={group} className="flex flex-col gap-0.5">
          <p className="px-2.5 pb-1 text-xs font-semibold text-muted-foreground">
            {t(`help.groups.${group}`)}
          </p>
          {sections.map((s) => (
            <NavLink
              key={s.id}
              to={`/help/${s.id}`}
              className={({ isActive }) =>
                cn(
                  "flex items-center justify-between gap-2 rounded-md px-2.5 text-sm font-medium transition-colors",
                  compact ? "py-1.5" : "min-h-11 py-2",
                  isActive ? "bg-primary/10 text-primary" : "text-foreground hover:bg-muted",
                )
              }
            >
              {t(`help.sections.${s.id}`)}
              {isSeen(s.id) ? null : (
                <span
                  aria-label={t("help.unseen")}
                  className="h-2 w-2 shrink-0 rounded-full bg-warning"
                />
              )}
            </NavLink>
          ))}
        </div>
      ))}
    </nav>
  );
}
