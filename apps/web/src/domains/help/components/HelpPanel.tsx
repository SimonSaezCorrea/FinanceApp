import { lazy, Suspense } from "react";
import { ArrowLeft } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate } from "react-router";

import { helpSection, type HelpTarget } from "@finance/help";
import { Button } from "@finance/ui/src/shared/ui/button";
import { SidePanel } from "@finance/ui/src/shared/ui/overlay";

import { Skeleton } from "../../../shared/ui/skeleton";
import { appHelpHref, helpLanguage } from "../lib/helpLinks";

const HelpArticle = lazy(() => import("./HelpArticle"));

/**
 * The guide over the current screen (spec 043): a side panel (full screen on a phone) showing the
 * page of the section, at the anchor of the screen that opened it. A `help:` link inside opens that
 * page in the same panel with a way back; "Ir a …" goes to the section and closes. Closing leaves
 * the screen — and the URL — exactly as it was (FR-017).
 */
export function HelpPanel({
  stack,
  onClose,
  onNavigate,
  onBack,
}: Readonly<{
  stack: HelpTarget[];
  onClose: () => void;
  onNavigate: (target: HelpTarget) => void;
  onBack: () => void;
}>) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const current = stack[stack.length - 1];
  const lang = helpLanguage(i18n.language);

  if (!current) return null;
  const section = helpSection(current.section);
  const name = t(`help.sections.${current.section}`);

  return (
    <SidePanel
      open
      onOpenChange={(open) => (open ? undefined : onClose())}
      eyebrow={t("help.title")}
      title={name}
      leading={
        stack.length > 1 ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={onBack}
            aria-label={t("help.back")}
            className="w-8 px-0"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden />
          </Button>
        ) : undefined
      }
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link
            to={appHelpHref(current)}
            onClick={onClose}
            className="text-sm text-primary underline-offset-4 hover:underline"
          >
            {t("help.openFull")}
          </Link>
          <Button
            onClick={() => {
              onClose();
              navigate(section.appPath);
            }}
          >
            {t("help.goToSection", { section: name })}
          </Button>
        </div>
      }
    >
      <Suspense
        fallback={
          <div className="flex flex-col gap-3" aria-busy="true">
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-48 w-full rounded-xl" />
          </div>
        }
      >
        <HelpArticle
          key={`${current.section}#${current.anchor ?? ""}#${stack.length}`}
          target={current}
          lang={lang}
          onHelpLink={onNavigate}
        />
      </Suspense>
    </SidePanel>
  );
}
