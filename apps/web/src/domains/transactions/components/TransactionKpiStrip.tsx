import { useId, useState } from "react";
import { useTranslation } from "react-i18next";

import type { transactions } from "@finance/contracts";
import { formatMoney } from "@finance/money";

import { cn } from "@finance/ui/src/shared/lib/cn";
import { useAuth } from "../../auth/hooks/useAuth";
import { isFullMonthRange, toCurrencyKpis } from "../lib/transactionMetrics";
import type { CurrencyKpi } from "../lib/transactionMetrics";

function monthLabel(iso: string, locale: string): string {
  return new Date(iso).toLocaleDateString(locale, { month: "long", timeZone: "UTC" });
}

function Stat({
  label,
  dotClassName,
  amount,
  currency,
  locale,
}: Readonly<{
  label: string;
  dotClassName: string;
  amount: string | null;
  currency: string;
  locale: string;
}>) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <span className={cn("h-1.5 w-1.5 rounded-full", dotClassName)} aria-hidden />
        {label}
      </span>
      <span className="truncate text-lg font-semibold leading-8 tabular-nums">
        {amount === null ? (
          <span className="text-muted-foreground">—</span>
        ) : (
          formatMoney(amount, { currency, locale })
        )}
      </span>
    </div>
  );
}

interface TransactionKpiStripProps {
  /** Per-currency totals for the WHOLE filtered set (from the summary
   * endpoint), not just the pages loaded so far. */
  currencyTotals: transactions.TransactionSummary["currencyTotals"];
  from?: string;
  to?: string;
}

/** Summary bar above the movements table: net balance + income/expense minis. */
export function TransactionKpiStrip({
  currencyTotals,
  from,
  to,
}: Readonly<TransactionKpiStripProps>) {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const groups = toCurrencyKpis(currencyTotals);
  const fullMonth = isFullMonthRange(from, to);

  const balanceLabel =
    fullMonth && from
      ? t("transactions.kpi.balanceOf", { month: monthLabel(from, i18n.language) })
      : t("transactions.kpi.balance");

  // One row per currency the person uses (primary first), known before the totals arrive — so the
  // strip has its final height on the first paint instead of growing a row when a second currency
  // lands (a layout shift that pushed the filters and the table down). A currency with no movement
  // in the period keeps its row with a dash; one that has movements but isn't among the user's
  // currencies still gets its own row after them.
  const known = user ? [user.preferredCurrency, ...user.extraCurrencies] : [];
  const codes = [...known, ...groups.map((g) => g.currency).filter((c) => !known.includes(c))];
  const rows: { currency: string | null; kpi: CurrencyKpi | null }[] =
    codes.length > 0
      ? codes.map((c) => ({ currency: c, kpi: groups.find((g) => g.currency === c) ?? null }))
      : [{ currency: null, kpi: null }];

  const firstWithMovement = rows.find((r) => r.kpi)?.currency ?? null;
  const [picked, setPicked] = useState<string | null>(null);
  // The person's pick while it still exists; otherwise the first currency with movements in the
  // period (the primary when it has any), so the card never opens on an empty currency.
  const selected =
    rows.find((r) => r.currency === picked) ??
    rows.find((r) => r.currency === firstWithMovement) ??
    rows[0]!;
  const g = selected.kpi;
  const currency = selected.currency;
  const isNegative = g ? Number.parseFloat(g.netBalance) < 0 : false;
  const tabsId = useId();

  return (
    // ONE card; with more than one currency, the currencies are tabs in its header (scrolling
    // sideways when there are many) and the body shows the chosen one as Balance · Ingresos ·
    // Gastos spread over three columns. The tabs are the person's currencies, known before the
    // totals arrive, and the body keeps one height whatever it shows, so the totals landing never
    // move the filters below (Lighthouse CLS).
    <section className="overflow-hidden rounded-lg border bg-card">
      <div className="flex min-h-11 items-center justify-between gap-3 border-b px-4">
        <h2 className="shrink-0 py-2.5 text-xs font-medium text-muted-foreground">
          {balanceLabel}
        </h2>
        {rows.length > 1 ? (
          <div
            role="tablist"
            aria-label={t("transactions.kpi.currencies")}
            className="-mr-2 flex min-w-0 gap-1 overflow-x-auto py-1.5 pr-2 scrollbar-thin"
          >
            {rows.map((r) => {
              const active = r === selected;
              return (
                <button
                  key={r.currency ?? "empty"}
                  type="button"
                  role="tab"
                  id={`${tabsId}-${r.currency}`}
                  aria-selected={active}
                  aria-controls={`${tabsId}-panel`}
                  onClick={() => setPicked(r.currency)}
                  className={cn(
                    "shrink-0 rounded-md px-2.5 py-1 text-xs font-semibold tracking-wide transition-colors",
                    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    active
                      ? "bg-primary/15 text-foreground"
                      : r.kpi
                        ? "text-muted-foreground hover:text-foreground"
                        : "text-muted-foreground/60 hover:text-muted-foreground",
                  )}
                >
                  {r.currency}
                </button>
              );
            })}
          </div>
        ) : null}
      </div>

      <div
        id={`${tabsId}-panel`}
        role={rows.length > 1 ? "tabpanel" : undefined}
        aria-labelledby={rows.length > 1 ? `${tabsId}-${currency}` : undefined}
        className="grid grid-cols-2 gap-x-6 gap-y-3 p-4 sm:grid-cols-3"
      >
        <div className="col-span-2 flex min-w-0 flex-col gap-1 sm:col-span-1">
          <span className="text-xs text-muted-foreground">{t("transactions.kpi.balance")}</span>
          {g ? (
            <span
              className={cn(
                "truncate text-2xl font-bold leading-8 tabular-nums",
                isNegative ? "text-destructive" : "text-success",
              )}
            >
              {isNegative ? "−" : "+"}
              {formatMoney(g.netBalance.replace(/^-/, ""), {
                currency: g.currency,
                locale: i18n.language,
              })}
            </span>
          ) : (
            <span className="text-sm leading-8 text-muted-foreground">
              {currency ? t("transactions.kpi.noMovements") : "—"}
            </span>
          )}
        </div>
        <Stat
          label={t("transactions.kpi.income")}
          dotClassName="bg-success"
          amount={g?.totalIncome ?? null}
          currency={currency ?? "CLP"}
          locale={i18n.language}
        />
        <Stat
          label={t("transactions.kpi.expense")}
          dotClassName="bg-accent"
          amount={g?.totalExpense ?? null}
          currency={currency ?? "CLP"}
          locale={i18n.language}
        />
      </div>
    </section>
  );
}
