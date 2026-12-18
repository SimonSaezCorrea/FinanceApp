import { Check, ChevronDown, Search } from "lucide-react";
import { lazy, Suspense, useMemo, useState } from "react";
import { useQueries } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";

import { sectionsByGroup, type HelpSectionId } from "@finance/help";
import { loadHelpPage } from "@finance/help/lazy";
import { cn } from "@finance/ui/src/shared/lib/cn";

import { Skeleton } from "../../../shared/ui/skeleton";
import { useHelpPanel } from "../hooks/helpPanelContext";
import { helpLanguage } from "../lib/helpLinks";
import { buildIndex, plain, searchBlocks } from "../lib/helpSearch";
import { SectionIcon } from "../lib/sectionIcon";

const HelpSectionPreview = lazy(() => import("../components/HelpSectionPreview"));

function SeenMark({ seen }: Readonly<{ seen: boolean }>) {
  const { t } = useTranslation();
  return seen ? (
    <Check className="h-4 w-4 shrink-0 text-success" aria-label={t("help.seen")} />
  ) : (
    <span aria-label={t("help.unseen")} className="h-2 w-2 shrink-0 rounded-full bg-warning" />
  );
}

/**
 * The start of "Cómo usar mifik": the sections to choose from and what each one holds, before
 * opening it. Wide: the index beside a preview of the chosen section. Narrow: the index as an
 * accordion, each row opening in place with the same preview.
 */
export function HelpHome({ wide }: Readonly<{ wide: boolean }>) {
  const { t, i18n } = useTranslation();
  const lang = helpLanguage(i18n.language);
  const { isSeen } = useHelpPanel();
  const [query, setQuery] = useState("");
  const groups = useMemo(() => sectionsByGroup(), []);
  const all = groups.flatMap((g) => g.sections);
  const seenCount = all.filter((s) => isSeen(s.id)).length;
  // Where the person left off: the first guide they haven't opened.
  const [chosen, setChosen] = useState<HelpSectionId | null>(null);
  const selected = chosen ?? all.find((s) => !isSeen(s.id))?.id ?? all[0]!.id;

  const q = plain(query.trim());
  const visible = groups
    .map(({ group, sections }) => ({
      group,
      sections: q
        ? sections.filter((s) => plain(t(`help.sections.${s.id}`)).includes(q))
        : sections,
    }))
    .filter((g) => g.sections.length > 0);

  // Searching INSIDE the guides: from two letters on, every page is read (cached after the first).
  const searching = q.length >= 2;
  const pages = useQueries({
    queries: all.map((s) => ({
      queryKey: ["help-page", s.id, lang],
      queryFn: () => loadHelpPage(s.id, lang),
      staleTime: Infinity,
      enabled: searching,
    })),
  });
  const loaded = pages.flatMap((p) => (p.data ? [p.data] : []));
  const hits = useMemo(
    () => (searching ? searchBlocks(buildIndex(loaded), query) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `loaded` is rebuilt each render; its size is the signal
    [searching, query, loaded.length],
  );

  const pick = (id: HelpSectionId) => setChosen(wide ? id : chosen === id ? null : id);
  const openId = wide ? selected : chosen;

  const index = (
    <div className="flex flex-col gap-4">
      <label className="relative block">
        <span className="sr-only">{t("help.search")}</span>
        <Search
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden
        />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t("help.search")}
          className="h-11 w-full rounded-xl border border-input bg-card pl-9 pr-3 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm"
        />
      </label>

      <div className="flex items-center gap-3">
        <div
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={all.length}
          aria-valuenow={seenCount}
          className="h-1.5 w-28 overflow-hidden rounded-full bg-track"
        >
          <span
            className="block h-full rounded-full bg-primary"
            style={{ width: `${Math.round((seenCount / all.length) * 100)}%` }}
          />
        </div>
        <span className="text-xs tabular-nums text-muted-foreground">
          {t("help.progress", { seen: seenCount, total: all.length })}
        </span>
      </div>

      {visible.length === 0 && hits.length === 0 ? (
        <p className="py-6 text-sm text-muted-foreground">{t("help.noResults", { q: query })}</p>
      ) : null}

      {hits.length > 0 ? (
        <div className="flex flex-col gap-1">
          <p className="px-2.5 pb-1 text-xs font-semibold text-muted-foreground">
            {t("help.inContent")}
          </p>
          <ul className="flex flex-col">
            {hits.map((h) => (
              <li key={`${h.section}#${h.anchor}`}>
                <Link
                  to={`/help/${h.section}#${h.anchor}`}
                  className="flex min-h-11 flex-col justify-center gap-0.5 rounded-lg px-2.5 py-1.5 hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span className="text-xs text-muted-foreground">
                    {t(`help.sections.${h.section}`)} · {h.heading}
                  </span>
                  <span className="line-clamp-2 text-sm">{h.snippet}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <nav aria-label={t("help.title")} className="flex flex-col gap-4">
        {visible.map(({ group, sections }) => (
          <div key={group} className="flex flex-col gap-0.5">
            <p className="px-2.5 pb-1 text-xs font-semibold text-muted-foreground">
              {t(`help.groups.${group}`)}
            </p>
            {sections.map((s) => {
              const open = openId === s.id;
              return (
                <div key={s.id} className="flex flex-col">
                  <button
                    type="button"
                    onClick={() => pick(s.id)}
                    aria-expanded={wide ? undefined : open}
                    aria-pressed={wide ? open : undefined}
                    className={cn(
                      "flex min-h-11 items-center gap-3 rounded-lg px-2.5 py-1.5 text-left text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      open ? "bg-primary/10 text-primary" : "text-foreground hover:bg-muted",
                    )}
                  >
                    <SectionIcon section={s.id} className="h-8 w-8" />
                    <span className="min-w-0 flex-1 truncate">{t(`help.sections.${s.id}`)}</span>
                    <SeenMark seen={isSeen(s.id)} />
                    {wide ? null : (
                      <ChevronDown
                        className={cn(
                          "h-4 w-4 shrink-0 transition-transform",
                          open && "rotate-180",
                        )}
                        aria-hidden
                      />
                    )}
                  </button>
                  {!wide && open ? (
                    <div className="mx-1 mb-2 mt-1 rounded-xl bg-primary/5 p-3">
                      <Suspense fallback={<Skeleton className="h-32 w-full rounded-lg" />}>
                        <HelpSectionPreview section={s.id} compact />
                      </Suspense>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        ))}
      </nav>
    </div>
  );

  if (!wide) return index;
  return (
    <div className="grid grid-cols-[16rem_minmax(0,1fr)] items-start gap-8">
      <aside className="sticky top-0">{index}</aside>
      <section
        aria-live="polite"
        className="rounded-2xl border border-border bg-card p-6"
        key={selected}
      >
        <Suspense fallback={<Skeleton className="h-64 w-full rounded-xl" />}>
          <HelpSectionPreview section={selected} />
        </Suspense>
      </section>
    </div>
  );
}
