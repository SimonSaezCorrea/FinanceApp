import { useQuery } from "@tanstack/react-query";
import { ArrowRight } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";

import { helpSection, type HelpSectionId } from "@finance/help";
import { loadHelpPage } from "@finance/help/lazy";
import { shotFigure, shotSources } from "@finance/help/render";
import { buttonClasses } from "@finance/ui/src/shared/ui/button-classes";

import { Skeleton } from "../../../shared/ui/skeleton";
import { helpLanguage } from "../lib/helpLinks";
import { SectionIcon } from "../lib/sectionIcon";

/**
 * What a guide holds before opening it: its description and its topics (the `###` headings), each
 * a link to that spot. Reads the same page the article does (same query key, so opening the guide
 * afterwards costs nothing). Imported ONLY through `React.lazy`, like `HelpArticle`: the page
 * parser must stay out of the route's first load.
 */
export default function HelpSectionPreview({
  section,
  compact = false,
}: Readonly<{ section: HelpSectionId; compact?: boolean }>) {
  const { t, i18n } = useTranslation();
  const lang = helpLanguage(i18n.language);
  const page = useQuery({
    queryKey: ["help-page", section, lang],
    queryFn: () => loadHelpPage(section, lang),
    staleTime: Infinity,
  });
  const name = t(`help.sections.${section}`);
  const first = page.data?.shots[0];
  const shot = first ? shotFigure(shotSources(first.id), first.alt) : null;
  const topics = page.data?.anchors.filter((a) => a.level === 3).slice(0, 6) ?? [];

  return (
    <div className="flex flex-col gap-4">
      {compact ? null : (
        <div className="flex items-start gap-3">
          <SectionIcon section={section} className="h-12 w-12" />
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <h2 className="text-xl font-semibold tracking-tight">{name}</h2>
            <p className="text-sm text-muted-foreground">
              {t(`help.groups.${helpSection(section).group}`)}
              {page.data ? ` · ${t("help.topicCount", { count: topics.length })}` : null}
            </p>
          </div>
        </div>
      )}

      {page.isPending ? (
        <div className="flex flex-col gap-2" aria-busy="true">
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-4/5" />
          <Skeleton className="h-24 w-full rounded-xl" />
        </div>
      ) : null}
      {page.isError ? <p className="text-sm text-muted-foreground">{t("help.loadError")}</p> : null}

      {page.data ? (
        <>
          <p className="text-[15px] leading-relaxed">{page.data.description}</p>
          {shot ? (
            <div
              aria-hidden={false}
              className={`overflow-hidden rounded-xl border bg-muted/30 [mask-image:linear-gradient(to_bottom,black_75%,transparent)] ${compact ? "max-h-40" : "max-h-72"}`}
              // Our own bundled screenshot markup (never user input).
              dangerouslySetInnerHTML={{ __html: shot }}
            />
          ) : null}
          {topics.length > 0 ? (
            <div className="flex flex-col">
              <p className="pb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {t("help.learn")}
              </p>
              <ol className="flex flex-col">
                {topics.map((topic, i) => (
                  <li key={topic.id} className="border-t border-border first:border-t-0">
                    <Link
                      to={`/help/${section}#${topic.id}`}
                      className="flex min-h-11 items-center gap-3 rounded-md text-sm hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <span className="w-5 text-xs tabular-nums text-muted-foreground">
                        {i + 1}
                      </span>
                      {topic.title}
                    </Link>
                  </li>
                ))}
              </ol>
            </div>
          ) : null}
        </>
      ) : null}

      <Link
        to={`/help/${section}`}
        className={buttonClasses({ className: compact ? "h-12 w-full" : "h-11 self-start px-5" })}
      >
        {t("help.open")}
        <ArrowRight className="h-4 w-4" aria-hidden />
      </Link>
    </div>
  );
}
