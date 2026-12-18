import { type MouseEvent, useEffect, useMemo, useRef } from "react";
import { useTranslation } from "react-i18next";

import {
  renderHelpBody,
  shotSources,
  type HelpLanguage,
  type HelpTarget,
} from "@finance/help/render";
import { cn } from "@finance/ui/src/shared/lib/cn";

import { Skeleton } from "../../../shared/ui/skeleton";
import { ErrorState } from "../../../shared/ui/states";
import { useHelpPage } from "../hooks/useHelpPage";
import { appHelpHref, parseHelpLink } from "../lib/helpLinks";

/**
 * One page of the usage guide inside the app (spec 043): the SAME HTML the public site shows
 * (`renderHelpBody`), with `help:` links pointing at `/help/…`. A click on one of them is handed to
 * `onHelpLink` (the panel opens it in place, the "Cómo usar mifik" page navigates).
 *
 * Imported ONLY through `React.lazy`: it brings `marked` and the screenshot URLs, which must never
 * reach the app's first load.
 */
export default function HelpArticle({
  target,
  lang,
  onHelpLink,
  showTitle = false,
  contents = "inline",
  onRendered,
  className,
}: Readonly<{
  target: HelpTarget;
  lang: HelpLanguage;
  onHelpLink: (target: HelpTarget) => void;
  /** The "Cómo usar mifik" page shows the page title as its h1; the panel names it in its header. */
  showTitle?: boolean;
  /** "none" when the page draws its own contents (the side rail or the "Ir a…" sheet). */
  contents?: "inline" | "none";
  /** Called once the headings are in the DOM, so a rail can start watching them. */
  onRendered?: () => void;
  className?: string;
}>) {
  const { t } = useTranslation();
  const ref = useRef<HTMLDivElement>(null);
  const page = useHelpPage(target.section, lang);

  const html = useMemo(
    () =>
      page.data ? renderHelpBody(page.data, { linkHref: appHelpHref, shot: shotSources }) : "",
    [page.data],
  );

  // Opening at an anchor: once the page is in the DOM, bring that heading into view.
  useEffect(() => {
    if (!html) return;
    const root = ref.current;
    onRendered?.();
    if (!target.anchor) {
      root?.scrollIntoView?.({ block: "start" });
      return;
    }
    root?.querySelector(`[id="${target.anchor}"]`)?.scrollIntoView?.({ block: "start" });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- onRendered is a stable setter
  }, [html, target.anchor]);

  const onClick = (event: MouseEvent<HTMLDivElement>) => {
    const link = (event.target as HTMLElement).closest<HTMLAnchorElement>("a[data-help-link]");
    if (!link) return;
    event.preventDefault();
    onHelpLink(parseHelpLink(link.dataset.helpLink ?? ""));
  };

  const jump = (event: MouseEvent<HTMLAnchorElement>, id: string) => {
    event.preventDefault();
    ref.current?.querySelector(`[id="${id}"]`)?.scrollIntoView?.({ block: "start" });
  };

  if (page.isPending) {
    return (
      <div className="flex flex-col gap-3" aria-busy="true">
        <Skeleton className="h-6 w-2/3" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-5/6" />
        <Skeleton className="h-48 w-full rounded-xl" />
      </div>
    );
  }
  if (page.isError) {
    return (
      <ErrorState
        inline
        title={t("help.loadError")}
        retryLabel={t("help.retry")}
        onRetry={() => void page.refetch()}
      />
    );
  }

  const sections = page.data.anchors.filter((a) => a.level === 2);
  return (
    <article ref={ref} data-help-article className={cn("flex flex-col gap-4", className)}>
      {showTitle ? (
        <h1 className="text-2xl font-semibold tracking-tight">{page.data.title}</h1>
      ) : null}
      <p className="text-sm text-muted-foreground">{page.data.description}</p>
      {contents === "inline" ? (
        <nav aria-label={t("help.contents")} className="rounded-xl border bg-muted/40 px-4 py-3">
          <p className="text-xs font-semibold text-muted-foreground">{t("help.contents")}</p>
          <ul className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-sm">
            {sections.map((a) => (
              <li key={a.id}>
                <a
                  href={`#${a.id}`}
                  onClick={(e) => jump(e, a.id)}
                  className="text-primary underline-offset-4 hover:underline"
                >
                  {a.title}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      ) : null}
      {/* Our own Markdown, rendered by the shared renderer (never user input). */}
      <div className="prose-fik" onClick={onClick} dangerouslySetInnerHTML={{ __html: html }} />
    </article>
  );
}
