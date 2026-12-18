import { useEffect, useState, type MouseEvent } from "react";
import { ListTree } from "lucide-react";
import { useTranslation } from "react-i18next";

import { cn } from "@finance/ui/src/shared/lib/cn";
import { ResponsiveSurface } from "@finance/ui/src/shared/ui/overlay";

export interface HelpHeading {
  id: string;
  title: string;
}

/** Scroll to a heading of the open guide. */
export function jumpToHeading(id: string): void {
  document
    .querySelector(`[data-help-article] [id="${id}"]`)
    ?.scrollIntoView?.({ block: "start", behavior: "smooth" });
}

/** The heading being read: the first one in view, else the last one already passed. */
function useActiveHeading(ids: string[], enabled: boolean): string | undefined {
  const [active, setActive] = useState<string | undefined>(ids[0]);
  const key = ids.join("|");

  useEffect(() => {
    if (!enabled || typeof IntersectionObserver === "undefined") return;
    const list = key ? key.split("|") : [];
    const visible = new Set<string>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) visible.add(e.target.id);
          else visible.delete(e.target.id);
        }
        const first = list.find((id) => visible.has(id));
        if (first) setActive(first);
      },
      { rootMargin: "0px 0px -65% 0px" },
    );
    for (const id of list) {
      const el = document.querySelector(`[data-help-article] [id="${id}"]`);
      if (el) observer.observe(el);
    }
    return () => observer.disconnect();
  }, [key, enabled]);

  return active;
}

/** Wide screens: "En esta página", sticky beside the guide, marking where the reader is. */
export function HelpRail({
  headings,
  ready,
}: Readonly<{ headings: HelpHeading[]; ready: boolean }>) {
  const { t } = useTranslation();
  const active = useActiveHeading(
    headings.map((h) => h.id),
    ready,
  );
  const go = (e: MouseEvent, id: string) => {
    e.preventDefault();
    jumpToHeading(id);
  };

  return (
    <nav aria-label={t("help.contents")} className="sticky top-0 flex flex-col gap-2">
      <p className="text-xs font-semibold text-muted-foreground">{t("help.contents")}</p>
      <ul className="flex flex-col border-l">
        {headings.map((h) => (
          <li key={h.id}>
            <a
              href={`#${h.id}`}
              onClick={(e) => go(e, h.id)}
              aria-current={active === h.id ? "location" : undefined}
              className={cn(
                "-ml-px block border-l-2 py-1.5 pl-3 text-sm",
                active === h.id
                  ? "border-primary font-medium text-foreground"
                  : "border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              {h.title}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/**
 * Tablet and phone: a floating "Ir a…" pill (above the phone's tab bar) that opens the list of
 * parts of this guide, so the reader jumps without scrolling back to the top.
 */
export function HelpJump({
  headings,
  ready,
}: Readonly<{ headings: HelpHeading[]; ready: boolean }>) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const active = useActiveHeading(
    headings.map((h) => h.id),
    ready,
  );

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] right-4 z-20 inline-flex min-h-11 items-center gap-2 rounded-full border bg-card px-4 text-sm font-medium shadow-md active:scale-[0.97] sm:bottom-6"
      >
        <ListTree className="h-4 w-4" aria-hidden />
        {t("help.jumpTo")}
      </button>
      <ResponsiveSurface
        open={open}
        onOpenChange={setOpen}
        title={t("help.contents")}
        className="max-w-sm"
      >
        <ul className="flex flex-col">
          {headings.map((h) => (
            <li key={h.id}>
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  // Let the sheet release the scroll lock before scrolling.
                  setTimeout(() => jumpToHeading(h.id), 50);
                }}
                aria-current={active === h.id ? "location" : undefined}
                className={cn(
                  "flex min-h-12 w-full items-center rounded-lg px-3 text-left text-sm hover:bg-muted",
                  active === h.id && "bg-primary/10 font-medium",
                )}
              >
                {h.title}
              </button>
            </li>
          ))}
        </ul>
      </ResponsiveSurface>
    </>
  );
}
