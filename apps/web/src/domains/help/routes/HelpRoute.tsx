import { ChevronLeft } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link, Navigate, useParams } from "react-router";

import { isHelpSectionId } from "@finance/help";
import { withBrand } from "@finance/ui/src/shared/lib/brand";

import { HELP_PANES_MIN_WIDTH, useElementWidth } from "../../../shared/lib/useElementWidth";
import { PageHeader } from "../../../shared/ui/page-header";
import { HelpIndex } from "./HelpIndex";
import { HelpPageView } from "./HelpPageView";

/**
 * "Cómo usar mifik" (spec 043): the index of sections and one guide page per section. Its shape
 * follows its OWN width (the collapsible sidebar changes the room it gets): from
 * `HELP_PANES_MIN_WIDTH` the index sits beside the page; narrower, `/help` is the index and each
 * page is its own screen with a way back.
 */
export function HelpRoute() {
  const { t } = useTranslation();
  const { section } = useParams();
  const [measure, width] = useElementWidth();
  const wide = width !== null && width >= HELP_PANES_MIN_WIDTH;

  if (section !== undefined && !isHelpSectionId(section)) return <Navigate to="/help" replace />;

  return (
    <div ref={measure} className="mx-auto flex w-full max-w-5xl flex-col gap-6">
      {wide || !section ? (
        <PageHeader title={t("help.title")} description={withBrand(t("help.subtitle"))} />
      ) : (
        <Link
          to="/help"
          className="-ml-2 inline-flex min-h-11 items-center gap-1 self-start rounded-md px-2 text-sm font-medium text-muted-foreground hover:text-foreground"
        >
          <ChevronLeft className="h-4 w-4" aria-hidden />
          {t("help.title")}
        </Link>
      )}
      {wide ? (
        <div className="grid grid-cols-[14rem_minmax(0,1fr)] items-start gap-8">
          <aside className="sticky top-0">
            <HelpIndex compact />
          </aside>
          {section ? (
            <HelpPageView section={section} />
          ) : (
            <p className="text-sm text-muted-foreground">{withBrand(t("help.subtitle"))}</p>
          )}
        </div>
      ) : section ? (
        <HelpPageView section={section} />
      ) : (
        <HelpIndex />
      )}
    </div>
  );
}
