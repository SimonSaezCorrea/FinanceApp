import * as RadixDialog from "@radix-ui/react-dialog";
import { AlertTriangle, BookOpen, CalendarClock, type LucideIcon, Search } from "lucide-react";
import { type KeyboardEvent, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";

import { HELP_SECTIONS } from "@finance/help";
import { formatMoney } from "@finance/money";

import { cn } from "@finance/ui/src/shared/lib/cn";
import { keepOpenOnToast } from "@finance/ui/src/shared/ui/overlay";

import { useDueLabel } from "../../domains/dashboard/hooks/useDueLabel";
import type { AttentionItem } from "../../domains/dashboard/lib/metrics";
import { useAuth } from "../../domains/auth/hooks/useAuth";
import { normalizeQuery, PALETTE_DESTINATIONS } from "./navItems";
import type { NavAction } from "./useNavActions";

interface Entry {
  id: string;
  group: "today" | "actions" | "goTo" | "guides";
  label: string;
  hint?: string;
  icon: LucideIcon;
  warm?: boolean;
  text: string;
  run: () => void;
}

const GROUP_ORDER: Entry["group"][] = ["today", "actions", "goTo", "guides"];

/**
 * Ctrl K: one box that goes anywhere. Empty, it puts first what is due ("Para hoy"), then the
 * actions and the sections; typing filters sections, actions and guides at once. Arrows move,
 * Enter opens, Escape closes.
 */
export function CommandPalette({
  open,
  onOpenChange,
  actions,
  attention,
}: Readonly<{
  open: boolean;
  onOpenChange: (open: boolean) => void;
  actions: NavAction[];
  attention: AttentionItem[];
}>) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const dueLabel = useDueLabel();
  const { user } = useAuth();
  const hideAmounts = user?.hideBalances === true;
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);

  const close = () => {
    onOpenChange(false);
    setQuery("");
    setActive(0);
  };

  const entries = useMemo<Entry[]>(() => {
    const now = new Date();
    const today: Entry[] = attention.slice(0, 3).map((item) => {
      const label =
        item.kind === "statement"
          ? t("dashboard.attention.statement", { account: item.label })
          : item.label;
      return {
        id: `today:${item.id}`,
        group: "today",
        label,
        // "Ocultar saldos" hides the figure here too; the due date stays.
        hint: hideAmounts
          ? dueLabel(item.date, now)
          : `${formatMoney(item.amount, { locale: i18n.language, currency: item.currency })} · ${dueLabel(item.date, now)}`,
        icon: item.overdue ? AlertTriangle : CalendarClock,
        warm: true,
        text: label,
        run: () => navigate(item.href),
      };
    });
    const acts: Entry[] = actions.map((a) => ({
      id: `action:${a.id}`,
      group: "actions",
      label: a.label,
      hint: a.hint,
      icon: a.icon,
      warm: a.urgent,
      text: `${a.label} ${a.keywords}`,
      run: a.run,
    }));
    const places: Entry[] = PALETTE_DESTINATIONS.map((item) => ({
      id: `go:${item.to}`,
      group: "goTo",
      label: t(item.key),
      icon: item.icon,
      text: `${t(item.key)} ${item.keywords ?? ""}`,
      run: () => navigate(item.to),
    }));
    const guides: Entry[] = HELP_SECTIONS.map((s) => {
      const name = t(`help.sections.${s.id}`);
      return {
        id: `guide:${s.id}`,
        group: "guides",
        label: t("nav.palette.guide", { section: name }),
        icon: BookOpen,
        // A guide is found by the same words as its section ("dólar" finds the rates guide).
        text: `${name} ${t("nav.palette.guideWords")} ${
          PALETTE_DESTINATIONS.find((d) => d.to === s.appPath)?.keywords ?? ""
        }`,
        run: () => navigate(`/help/${s.id}`),
      };
    });
    return [...today, ...acts, ...places, ...guides];
  }, [attention, actions, navigate, t, i18n.language, dueLabel, hideAmounts]);

  const q = normalizeQuery(query);
  const visible = useMemo(() => {
    const list = q
      ? entries.filter((e) => e.group !== "today" && normalizeQuery(e.text).includes(q))
      : entries.filter((e) => e.group !== "guides");
    // Keep the groups in their order, whatever the list's own order.
    return GROUP_ORDER.flatMap((g) => list.filter((e) => e.group === g));
  }, [entries, q]);

  const safeActive = Math.min(active, Math.max(visible.length - 1, 0));

  const runEntry = (entry: Entry) => {
    close();
    entry.run();
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (visible.length === 0) return;
      const step = e.key === "ArrowDown" ? 1 : -1;
      setActive((safeActive + step + visible.length) % visible.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      const entry = visible[safeActive];
      if (entry) runEntry(entry);
    }
  };

  const groupTitle: Record<Entry["group"], string> = {
    today: t("nav.palette.today"),
    actions: t("nav.palette.actions"),
    goTo: t("nav.palette.goTo"),
    guides: t("nav.palette.guides"),
  };
  const activeId = visible[safeActive]?.id;

  return (
    <RadixDialog.Root open={open} onOpenChange={(o) => (o ? onOpenChange(true) : close())}>
      <RadixDialog.Portal>
        <RadixDialog.Overlay className="fixed inset-0 z-overlay bg-black/60 backdrop-blur-sm" />
        <RadixDialog.Content
          onInteractOutside={keepOpenOnToast}
          aria-describedby={undefined}
          className="fixed inset-x-3 top-[10vh] z-modal mx-auto flex max-h-[75vh] max-w-xl flex-col overflow-hidden rounded-2xl border bg-card shadow-2xl focus:outline-none"
        >
          <RadixDialog.Title className="sr-only">{t("nav.palette.title")}</RadixDialog.Title>
          <div className="flex items-center gap-3 border-b px-4">
            <Search className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
            <input
              autoFocus
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setActive(0);
              }}
              onKeyDown={onKeyDown}
              role="combobox"
              aria-expanded
              aria-controls="command-palette-list"
              aria-activedescendant={activeId ? `cp-${activeId}` : undefined}
              aria-label={t("nav.palette.placeholder")}
              placeholder={t("nav.palette.placeholder")}
              className="h-14 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground sm:text-sm"
            />
            <kbd className="hidden rounded border bg-surface2 px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground sm:block">
              Esc
            </kbd>
          </div>

          <div
            id="command-palette-list"
            role="listbox"
            aria-label={t("nav.palette.title")}
            className="scrollbar-thin flex-1 overflow-y-auto p-2"
          >
            {visible.length === 0 ? (
              <p className="px-3 py-8 text-center text-sm text-muted-foreground">
                {t("nav.palette.noResults", { query })}
              </p>
            ) : (
              GROUP_ORDER.map((group) => {
                const rows = visible.filter((e) => e.group === group);
                if (rows.length === 0) return null;
                return (
                  <div key={group} role="group" aria-label={groupTitle[group]} className="pb-1">
                    <p className="px-3 pb-1 pt-2 text-xs font-semibold text-muted-foreground">
                      {groupTitle[group]}
                    </p>
                    {rows.map((entry) => {
                      const Icon = entry.icon;
                      const isActive = entry.id === activeId;
                      return (
                        <div
                          key={entry.id}
                          id={`cp-${entry.id}`}
                          role="option"
                          aria-selected={isActive}
                          onMouseMove={() => setActive(visible.indexOf(entry))}
                          onClick={() => runEntry(entry)}
                          className={cn(
                            "flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2",
                            isActive && "bg-muted",
                          )}
                        >
                          <span
                            className={cn(
                              "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg",
                              entry.warm ? "bg-accent/15 text-accent" : "bg-chip text-primary",
                            )}
                          >
                            <Icon className="h-4 w-4" aria-hidden />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-medium">
                              {entry.label}
                            </span>
                            {entry.hint ? (
                              <span className="block truncate text-xs text-muted-foreground">
                                {entry.hint}
                              </span>
                            ) : null}
                          </span>
                          {isActive ? (
                            <kbd
                              aria-hidden
                              className="hidden rounded border bg-surface2 px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground sm:block"
                            >
                              ↵
                            </kbd>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                );
              })
            )}
          </div>

          <div className="hidden items-center gap-4 border-t px-4 py-2 text-xs text-muted-foreground sm:flex">
            <span>
              <kbd className="font-mono">↑↓</kbd> {t("nav.palette.hintMove")}
            </span>
            <span>
              <kbd className="font-mono">↵</kbd> {t("nav.palette.hintOpen")}
            </span>
            <span>
              <kbd className="font-mono">Esc</kbd> {t("nav.palette.hintClose")}
            </span>
          </div>
        </RadixDialog.Content>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  );
}
