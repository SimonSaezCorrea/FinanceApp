import { lazy, Suspense, useEffect, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link, useLocation, useNavigate } from "react-router";

import { helpSection, neighbours, type HelpSectionId } from "@finance/help";
import { buttonClasses } from "@finance/ui/src/shared/ui/button-classes";

import { Skeleton } from "../../../shared/ui/skeleton";
import { HelpJump, HelpRail } from "../components/HelpContents";
import { useHelpPanel } from "../hooks/helpPanelContext";
import { useHelpPage } from "../hooks/useHelpPage";
import { appHelpHref, helpLanguage } from "../lib/helpLinks";

const HelpArticle = lazy(() => import("../components/HelpArticle"));

/** One guide page inside "Cómo usar mifik" (spec 043), with the way to its section and its
 * neighbours. Opening it marks the section as seen. */
export function HelpPageView({
  section,
  rail,
}: Readonly<{ section: HelpSectionId; rail: boolean }>) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { hash } = useLocation();
  const { markSeen } = useHelpPanel();
  const { previous, next } = neighbours(section);
  const name = t(`help.sections.${section}`);
  const anchor = hash ? decodeURIComponent(hash.slice(1)) : undefined;
  const lang = helpLanguage(i18n.language);
  const page = useHelpPage(section, lang);
  const headings = (page.data?.anchors ?? [])
    .filter((a) => a.level === 2)
    .map((a) => ({ id: a.id, title: a.title }));
  const [rendered, setRendered] = useState<HelpSectionId | null>(null);
  const ready = rendered === section;

  useEffect(() => markSeen(section), [section, markSeen]);

  return (
    <div
      className={
        rail
          ? "grid min-w-0 grid-cols-[minmax(0,1fr)_12rem] items-start gap-8"
          : "flex min-w-0 flex-col gap-6 pb-16"
      }
    >
      <div className="flex min-w-0 flex-col gap-6">
        <Suspense
          fallback={
            <div className="flex flex-col gap-3" aria-busy="true">
              <Skeleton className="h-8 w-1/2" />
              <Skeleton className="h-48 w-full rounded-xl" />
            </div>
          }
        >
          <HelpArticle
            key={section}
            target={anchor ? { section, anchor } : { section }}
            lang={lang}
            showTitle
            contents="none"
            onRendered={() => setRendered(section)}
            onHelpLink={(target) => navigate(appHelpHref(target))}
          />
        </Suspense>

        <Link
          to={helpSection(section).appPath}
          className={buttonClasses({ className: "self-start" })}
        >
          {t("help.goToSection", { section: name })}
        </Link>

        <nav aria-label={t("help.title")} className="grid grid-cols-2 gap-3 border-t pt-4">
          {previous ? (
            <Link
              to={`/help/${previous.id}`}
              className="flex flex-col gap-0.5 rounded-xl border p-3 text-sm hover:bg-muted"
            >
              <span className="flex items-center gap-1 text-xs text-muted-foreground">
                <ChevronLeft className="h-3.5 w-3.5" aria-hidden />
                {t("help.previous")}
              </span>
              <span className="font-medium">{t(`help.sections.${previous.id}`)}</span>
            </Link>
          ) : (
            <span />
          )}
          {next ? (
            <Link
              to={`/help/${next.id}`}
              className="flex flex-col items-end gap-0.5 rounded-xl border p-3 text-right text-sm hover:bg-muted"
            >
              <span className="flex items-center gap-1 text-xs text-muted-foreground">
                {t("help.next")}
                <ChevronRight className="h-3.5 w-3.5" aria-hidden />
              </span>
              <span className="font-medium">{t(`help.sections.${next.id}`)}</span>
            </Link>
          ) : null}
        </nav>
      </div>
      {rail ? <HelpRail headings={headings} ready={ready} /> : null}
      {!rail && headings.length > 1 ? <HelpJump headings={headings} ready={ready} /> : null}
    </div>
  );
}
