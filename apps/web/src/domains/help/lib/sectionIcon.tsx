import { CircleHelp } from "lucide-react";

import { helpSection, type HelpSectionId } from "@finance/help";
import { cn } from "@finance/ui/src/shared/lib/cn";

import { PANEL, PINNABLE, PROFILE, SUPPORT } from "../../../app/nav/navItems";

const NAV = [PANEL, ...PINNABLE, PROFILE, SUPPORT];

/** The icon the app's navigation gives the section a guide is about. */
export function SectionIcon({
  section,
  className,
}: Readonly<{ section: HelpSectionId; className?: string }>) {
  const Icon = NAV.find((n) => n.to === helpSection(section).appPath)?.icon ?? CircleHelp;
  return (
    <span
      className={cn(
        "flex shrink-0 items-center justify-center rounded-xl bg-chip text-primary",
        className,
      )}
    >
      <Icon className="h-1/2 w-1/2" aria-hidden />
    </span>
  );
}
