import type { ReactNode } from "react";
import type { HelpScreen } from "@finance/help";
import { withBrand } from "@finance/ui/src/shared/lib/brand";

import { HelpButton } from "../../help/components/HelpButton";

/** Each section's "?" opens its own part of the Profile guide (spec 043). */
const HELP_SCREEN: Record<string, HelpScreen> = {
  personal: "profile.personal",
  security: "profile.security",
  preferences: "profile.preferences",
  privacy: "profile.privacy",
};

/** The frame every profile section shares (specs/029): its own `h1` (focus target when the
 * section opens) and an optional one-line description, then the section's blocks. */
export function ProfileSectionPage({
  id,
  title,
  description,
  children,
}: Readonly<{ id: string; title: string; description?: string; children: ReactNode }>) {
  const headingId = `profile-${id}-title`;
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-5">
      <header className="flex flex-col gap-1.5">
        <div className="flex items-center gap-1">
          <h1
            id={headingId}
            tabIndex={-1}
            className="text-xl font-semibold tracking-tight focus:outline-none"
          >
            {title}
          </h1>
          <HelpButton screen={HELP_SCREEN[id] ?? "profile"} />
        </div>
        {description ? (
          <p className="text-sm text-muted-foreground">{withBrand(description)}</p>
        ) : null}
      </header>
      {children}
    </section>
  );
}
