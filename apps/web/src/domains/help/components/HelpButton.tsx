import { CircleHelp } from "lucide-react";
import { useTranslation } from "react-i18next";

import { HELP_SCREENS, type HelpScreen } from "@finance/help";
import { cn } from "@finance/ui/src/shared/lib/cn";
import { Button } from "@finance/ui/src/shared/ui/button";

import { useHelpPanel } from "../hooks/helpPanelContext";

/**
 * The "?" of a screen (spec 043): opens its guide at the screen's anchor, over the page. A soft dot
 * while the person hasn't opened that section's guide yet.
 */
export function HelpButton({
  screen,
  className,
}: Readonly<{ screen: HelpScreen; className?: string }>) {
  const { t } = useTranslation();
  const { openHelp, isSeen } = useHelpPanel();
  const section = HELP_SCREENS[screen].section;
  const label = t("help.button", { section: t(`help.sections.${section}`) });
  const unseen = !isSeen(section);

  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      aria-label={label}
      title={label}
      onClick={() => openHelp(screen)}
      className={cn(
        "relative h-9 w-9 shrink-0 px-0 text-muted-foreground hover:text-foreground",
        className,
      )}
      data-help-screen={screen}
    >
      <CircleHelp className="h-5 w-5" aria-hidden />
      {unseen ? (
        <span
          data-help-unseen
          aria-hidden
          className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-warning ring-2 ring-card"
        />
      ) : null}
    </Button>
  );
}
