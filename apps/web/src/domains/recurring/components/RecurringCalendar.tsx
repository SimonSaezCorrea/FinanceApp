import { ChevronLeft, ChevronRight } from "lucide-react";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import type { accounts as accountsContract, recurring } from "@finance/contracts";
import { formatMoney, sumMoney } from "@finance/money";

import { cn } from "@finance/ui/src/shared/lib/cn";
import { Button } from "@finance/ui/src/shared/ui/button";
import { dueNote, formatShortDate } from "../lib/recurringMetrics";
import { monthCells } from "../lib/recurringCalendar";

interface Props {
  /** Running series only: paused and finished ones charge nothing. */
  readonly active: recurring.RecurringExpense[];
  readonly accounts: accountsContract.BankAccount[];
  readonly onSelect: (r: recurring.RecurringExpense) => void;
}

const VISIBLE_CHIPS = 2;

/**
 * Month view of the fixed expenses: each running series on the days it
 * charges (stepped from its anchor like the API's `nextDueAt`), what's already
 * gone out this month vs. what's still to come, and the next charges beside.
 */
export function RecurringCalendar({ active, accounts, onSelect }: Props) {
  const { t, i18n } = useTranslation();
  const now = new Date();
  const [cursor, setCursor] = useState({ year: now.getFullYear(), month: now.getMonth() });
  const todayKey = now.getFullYear() * 10_000 + (now.getMonth() + 1) * 100 + now.getDate();
  const keyOf = (day: number) => cursor.year * 10_000 + (cursor.month + 1) * 100 + day;

  const cells = useMemo(
    () => monthCells(active, cursor.year, cursor.month),
    [active, cursor.year, cursor.month],
  );
  const monthLabel = new Date(cursor.year, cursor.month, 1).toLocaleDateString(i18n.language, {
    month: "long",
    year: "numeric",
  });
  const weekdays = useMemo(
    // 2024-01-01 is a Monday.
    () =>
      Array.from({ length: 7 }, (_, i) =>
        new Date(2024, 0, 1 + i).toLocaleDateString(i18n.language, { weekday: "short" }),
      ),
    [i18n.language],
  );

  // Totals per currency: charged = day already reached, pending = still ahead.
  const totals = useMemo(() => {
    const byCurrency = new Map<string, { charged: string[]; pending: string[] }>();
    for (const cell of cells) {
      if (cell.day === null) continue;
      const done = keyOf(cell.day) <= todayKey;
      for (const r of cell.charges) {
        const entry = byCurrency.get(r.currency) ?? { charged: [], pending: [] };
        entry[done ? "charged" : "pending"].push(r.amount);
        byCurrency.set(r.currency, entry);
      }
    }
    return Array.from(byCurrency.entries()).map(([currency, v]) => ({
      currency,
      charged: sumMoney(v.charged),
      pending: sumMoney(v.pending),
      count: v.charged.length + v.pending.length,
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cells, todayKey]);

  const upcoming = useMemo(
    () =>
      active
        .filter((r) => r.nextDueAt !== null)
        .sort((a, b) => (a.nextDueAt ?? "").localeCompare(b.nextDueAt ?? ""))
        .slice(0, 5),
    [active],
  );
  const accountName = (id: string | null) => accounts.find((a) => a.id === id)?.name ?? null;
  const money = (value: string, currency: string) =>
    formatMoney(value, { locale: i18n.language, currency });

  function shift(delta: number) {
    setCursor((c) => {
      const d = new Date(c.year, c.month + delta, 1);
      return { year: d.getFullYear(), month: d.getMonth() };
    });
  }

  return (
    <div className="flex flex-wrap items-start gap-6">
      <section className="flex min-w-0 flex-[999_1_520px] flex-col gap-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold capitalize text-foreground">{monthLabel}</h2>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              className="w-10 px-0"
              aria-label={t("recurring.calendar.prev")}
              onClick={() => shift(-1)}
            >
              <ChevronLeft className="h-4 w-4" aria-hidden />
            </Button>
            <Button
              variant="outline"
              onClick={() => setCursor({ year: now.getFullYear(), month: now.getMonth() })}
            >
              {t("recurring.calendar.today")}
            </Button>
            <Button
              variant="outline"
              className="w-10 px-0"
              aria-label={t("recurring.calendar.next")}
              onClick={() => shift(1)}
            >
              <ChevronRight className="h-4 w-4" aria-hidden />
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-7 gap-1.5" role="grid" aria-label={monthLabel}>
          {weekdays.map((w) => (
            <div
              key={w}
              role="columnheader"
              className="px-1 text-xs font-semibold uppercase text-muted-foreground"
            >
              {w}
            </div>
          ))}
          {cells.map((cell, i) => {
            if (cell.day === null) return <div key={i} role="gridcell" aria-hidden />;
            const key = keyOf(cell.day);
            const isToday = key === todayKey;
            const done = key < todayKey;
            const shown = cell.charges.slice(0, VISIBLE_CHIPS);
            const extra = cell.charges.length - shown.length;
            return (
              <div
                key={i}
                role="gridcell"
                className={cn(
                  "flex min-h-[64px] flex-col gap-1 overflow-hidden rounded-lg border bg-card p-1.5 sm:min-h-[88px] sm:p-2",
                  isToday ? "border-primary" : "border-border",
                  cell.charges.length > 0 && !done && "bg-accent/10",
                )}
              >
                <span
                  className={cn(
                    "text-[13px]",
                    isToday ? "font-bold text-primary" : "text-muted-foreground",
                  )}
                >
                  {cell.day}
                </span>
                {shown.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => onSelect(r)}
                    title={`${r.label} · ${money(r.amount, r.currency)}`}
                    className={cn(
                      "flex min-w-0 flex-col rounded text-left text-xs leading-tight focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      done ? "text-muted-foreground" : "text-accent",
                    )}
                  >
                    <span className="truncate font-semibold max-sm:hidden">{r.label}</span>
                    <span className="truncate tabular-nums max-sm:font-semibold">
                      {money(r.amount, r.currency)}
                    </span>
                  </button>
                ))}
                {extra > 0 ? <span className="text-xs text-muted-foreground">+{extra}</span> : null}
              </div>
            );
          })}
        </div>

        <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-[3px] bg-accent" aria-hidden />
            {t("recurring.calendar.pending")}
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-[3px] bg-muted-foreground/50" aria-hidden />
            {t("recurring.calendar.charged")}
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full border-2 border-primary" aria-hidden />
            {t("recurring.calendar.today")}
          </span>
        </div>
      </section>

      <aside className="flex min-w-0 flex-[1_1_280px] flex-col gap-4 lg:max-w-[340px]">
        <div className="rounded-xl border border-border bg-card p-4">
          <h3 className="text-[13px] text-muted-foreground">
            {t("recurring.calendar.monthTotal")}
          </h3>
          {totals.length === 0 ? (
            <p className="mt-2 text-sm text-muted-foreground">{t("recurring.calendar.none")}</p>
          ) : (
            totals.map((row) => (
              <div key={row.currency} className="mt-2 first:mt-1">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-2xl font-bold tabular-nums">
                    {money(sumMoney([row.charged, row.pending]), row.currency)}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {t("recurring.calendar.charges", { count: row.count })}
                  </span>
                </div>
                <div className="mt-2 flex justify-between text-xs">
                  <span className="text-muted-foreground">
                    {t("recurring.calendar.chargedAmount", {
                      amount: money(row.charged, row.currency),
                    })}
                  </span>
                  <span className="font-semibold text-accent">
                    {t("recurring.calendar.pendingAmount", {
                      amount: money(row.pending, row.currency),
                    })}
                  </span>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="rounded-xl border border-border bg-card px-4 py-2">
          <h3 className="py-2 text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground">
            {t("recurring.calendar.upcoming")}
          </h3>
          {upcoming.length === 0 ? (
            <p className="py-3 text-sm text-muted-foreground">
              {t("recurring.calendar.noUpcoming")}
            </p>
          ) : null}
          {upcoming.map((r) => {
            const { days } = dueNote(r.nextDueAt as string);
            const note =
              days === 0
                ? t("recurring.due.today")
                : days === 1
                  ? t("recurring.due.tomorrow")
                  : t("recurring.due.inDays", { count: days });
            return (
              <button
                key={r.id}
                type="button"
                onClick={() => onSelect(r)}
                className="flex w-full items-center gap-3 border-t border-border py-3 text-left focus-visible:outline-none focus-visible:underline"
              >
                <span className="w-12 shrink-0 text-center text-sm font-semibold capitalize">
                  {formatShortDate(r.nextDueAt as string, i18n.language)}
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-sm font-semibold">{r.label}</span>
                  <span className="truncate text-xs text-muted-foreground">
                    {[accountName(r.bankAccountId), note].filter(Boolean).join(" · ")}
                  </span>
                </span>
                <span className="text-sm font-semibold tabular-nums">
                  {money(r.amount, r.currency)}
                </span>
              </button>
            );
          })}
        </div>
      </aside>
    </div>
  );
}
