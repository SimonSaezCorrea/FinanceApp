import type { ReactNode } from "react";

import type { HelpScreen } from "@finance/help";
import { cn } from "@finance/ui/src/shared/lib/cn";

import { HelpButton } from "../../domains/help/components/HelpButton";

interface PageHeaderProps {
  title: string;
  /** Takes a node so a loading view can reserve the line with a skeleton, which
   *  keeps the header from growing a row when the real subtitle lands. */
  description?: ReactNode;
  actions?: ReactNode;
  /** The screen whose guide its "?" opens (spec 043), shown beside the title. */
  help?: HelpScreen;
  className?: string;
}

export function PageHeader({ title, description, actions, help, className }: PageHeaderProps) {
  return (
    // No margin of its own: every caller already places this in a `gap-*`
    // flex column alongside its next section — a hardcoded `mb-6` here used
    // to stack ON TOP of that gap, doubling the space below the header.
    // Stacks on narrow viewports: side by side, the action button squeezes the
    // title until it wraps mid-word (320px).
    <div
      className={cn(
        "flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4",
        className,
      )}
    >
      <div className="min-w-0">
        <div className="flex items-center gap-1">
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
          {help ? <HelpButton screen={help} /> : null}
        </div>
        {description ? <p className="mt-1 text-sm text-muted-foreground">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}
