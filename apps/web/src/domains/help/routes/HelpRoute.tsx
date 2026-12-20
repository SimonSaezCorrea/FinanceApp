import { useTranslation } from "react-i18next";
import { Navigate, useParams } from "react-router";

import { isHelpSectionId } from "@finance/help";
import { withBrand } from "@finance/ui/src/shared/lib/brand";

import {
  HELP_PANES_MIN_WIDTH,
  HELP_RAIL_MIN_WIDTH,
  useElementWidth,
} from "../../../shared/lib/useElementWidth";
import { PageHeader } from "../../../shared/ui/page-header";
import { ScreenBackBar } from "../../../shared/ui/screen-chrome";
import { HelpHome } from "./HelpHome";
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
  // The "En esta página" rail needs room for index + guide + rail.
  const rail = width !== null && width >= HELP_RAIL_MIN_WIDTH;

  if (section !== undefined && !isHelpSectionId(section)) return <Navigate to="/help" replace />;

  return (
    <div ref={measure} className="mx-auto flex w-full max-w-7xl flex-col gap-6">
      {wide || !section ? (
        <PageHeader title={t("help.title")} description={withBrand(t("help.subtitle"))} />
      ) : (
        <ScreenBackBar to="/help" label={t("help.title")} />
      )}
      {section === undefined ? (
        <HelpHome wide={wide} />
      ) : wide ? (
        <div className="grid grid-cols-[14rem_minmax(0,1fr)] items-start gap-8">
          <aside className="sticky top-0">
            <HelpIndex compact />
          </aside>
          <HelpPageView section={section} rail={rail} />
        </div>
      ) : (
        <HelpPageView section={section} rail={false} />
      )}
    </div>
  );
}
