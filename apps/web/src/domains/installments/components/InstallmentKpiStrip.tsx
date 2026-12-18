import { formatMoney } from "@finance/money";
import type { installments } from "@finance/contracts";
import { ChevronRight, ClockAlert } from "lucide-react";
import { useTranslation } from "react-i18next";

import { cn } from "@finance/ui/src/shared/lib/cn";
import { type PlanKpis, paidCount, planKpis } from "../lib/installmentMetrics";

interface InstallmentKpiStripProps {
  readonly plans: installments.InstallmentPlan[];
  /** Tapping the overdue row of the compact summary opens that plan. */
  readonly onOpenPlan?: (id: string) => void;
}

/** Shown when there isn't a single plan yet to derive a currency from — CLP
 * (the MVP's primary market) with every figure at its own "nothing yet"
 * placeholder, the same choice Movimientos already makes for its own summary
 * card ("Balance de agosto: —") instead of hiding the whole strip. */
const EMPTY_CLP_KPIS: PlanKpis = {
  currency: "CLP",
  thisMonth: "0",
  pendingTotal: "0",
  nextDueDate: null,
  nextIsOverdue: false,
  activeCount: 0,
};

/**
 * The four figures above the list: what this month costs, what is still owed, when
 * the next instalment falls, and how many plans are alive.
 *
 * One group of four per currency, labelled — with no exchange rate in this app,
 * adding CLP to USD would produce a number that means nothing, so they never share a
 * tile (FR-005/FR-005a).
 */
export function InstallmentKpiStrip({ plans, onOpenPlan }: InstallmentKpiStripProps) {
  const { t, i18n } = useTranslation();
  const groups = planKpis(plans);
  const displayGroups = groups.length > 0 ? groups : [EMPTY_CLP_KPIS];

  return (
    <div className="flex flex-col gap-4">
      {displayGroups.map((kpi) => (
        <section key={kpi.currency} aria-label={kpi.currency} className="flex flex-col gap-2">
          {groups.length > 1 && (
            <h2 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              {kpi.currency}
            </h2>
          )}
          <CompactSummary
            kpi={kpi}
            plans={plans.filter((p) => p.currency === kpi.currency)}
            onOpenPlan={onOpenPlan}
          />
          <div className="hidden grid-cols-4 gap-3 lg:grid">
            <Tile label={t("installments.kpi.thisMonth")}>
              {formatMoney(kpi.thisMonth, { locale: i18n.language, currency: kpi.currency })}
            </Tile>
            <Tile label={t("installments.kpi.pending")}>
              {formatMoney(kpi.pendingTotal, { locale: i18n.language, currency: kpi.currency })}
            </Tile>
            <Tile label={t("installments.kpi.nextDue")} emphasis={kpi.nextIsOverdue}>
              {kpi.nextDueDate === null
                ? t("installments.kpi.nothingDue")
                : formatNextDue(kpi.nextDueDate, kpi.nextIsOverdue, i18n.language, t)}
            </Tile>
            <Tile label={t("installments.kpi.activePlans")}>{kpi.activeCount}</Tile>
          </div>
        </section>
      ))}
    </div>
  );
}

/**
 * Phone and tablet: ONE card instead of four tiles — this month's figure leads, what
 * is still owed beside it, and anything overdue is one tap from its plan.
 */
function CompactSummary({
  kpi,
  plans,
  onOpenPlan,
}: {
  readonly kpi: PlanKpis;
  readonly plans: installments.InstallmentPlan[];
  readonly onOpenPlan?: (id: string) => void;
}) {
  const { t, i18n } = useTranslation();
  const money = (value: string) =>
    formatMoney(value, { locale: i18n.language, currency: kpi.currency });
  const overdue = plans.filter((p) => p.status === "OVERDUE");
  const first = overdue[0];
  const paid = plans.reduce((sum, p) => sum + paidCount(p), 0);
  const total = plans.reduce((sum, p) => sum + p.installmentCount, 0);

  return (
    <div className="flex flex-col gap-3 rounded-lg border bg-card p-4 sm:p-5 lg:hidden">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="flex flex-col gap-1">
          <span className="text-xs text-muted-foreground">{t("installments.kpi.thisMonth")}</span>
          <span className="text-[28px] font-semibold leading-none tracking-tight tabular-nums">
            {money(kpi.thisMonth)}
          </span>
        </div>
        <div className="flex flex-col items-end gap-1 text-xs tabular-nums text-muted-foreground sm:hidden">
          {t("installments.kpi.pendingShort", { amount: money(kpi.pendingTotal) })}
        </div>
        <div className="hidden items-end gap-8 sm:flex">
          <div className="flex flex-col gap-1">
            <span className="text-xs text-muted-foreground">{t("installments.kpi.pending")}</span>
            <span className="text-lg font-semibold tabular-nums">{money(kpi.pendingTotal)}</span>
          </div>
          <div className="flex flex-col items-end gap-1">
            <span className="text-xs text-muted-foreground">
              {t("installments.kpi.activePlans")}
            </span>
            <span className="text-lg font-semibold tabular-nums">{kpi.activeCount}</span>
          </div>
        </div>
      </div>

      <div className="flex flex-col items-start justify-between gap-2 sm:flex-row sm:items-center">
        <span className="hidden text-xs text-muted-foreground sm:inline">
          {t("installments.kpi.paidOf", { paid, total })}
        </span>
        {first && (
          // Phone: a full-width 48px row under the figures; from `sm`, the same chip.
          <button
            type="button"
            onClick={() => onOpenPlan?.(first.id)}
            className="-mx-4 -mb-4 flex min-h-12 w-[calc(100%+2rem)] items-center justify-between gap-2 border-t border-border px-4 text-xs text-destructive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:m-0 sm:inline-flex sm:min-h-0 sm:w-auto sm:rounded-full sm:border-0 sm:bg-destructive/15 sm:px-2.5 sm:py-[3px] sm:font-medium"
          >
            <span className="inline-flex min-w-0 items-center gap-1.5 font-medium">
              <ClockAlert className="h-3.5 w-3.5 shrink-0 sm:h-3 sm:w-3" aria-hidden />
              <span className="truncate">
                {t("installments.kpi.overdue", { count: overdue.length })}
                <span className="sm:hidden"> · {first.title}</span>
              </span>
            </span>
            <span className="inline-flex items-center gap-0.5 sm:hidden">
              {t("installments.kpi.viewOverdue")}
              <ChevronRight className="h-4 w-4" aria-hidden />
            </span>
          </button>
        )}
      </div>
    </div>
  );
}

function formatNextDue(
  iso: string,
  overdue: boolean,
  locale: string,
  t: (key: string, opts?: Record<string, unknown>) => string,
): string {
  const date = new Date(iso).toLocaleDateString(locale, { day: "numeric", month: "short" });
  return overdue ? t("installments.kpi.overdueOn", { date }) : date;
}

interface TileProps {
  readonly label: string;
  /** Overdue is the one figure that must be readable as a problem at a glance (FR-006). */
  readonly emphasis?: boolean;
  readonly children: React.ReactNode;
}

function Tile({ label, emphasis = false, children }: TileProps) {
  return (
    <div className="flex flex-col gap-1 rounded-lg border bg-card p-4">
      <span className="text-xs text-muted-foreground">{label}</span>
      <span
        className={cn(
          "text-xl font-semibold tabular-nums tracking-tight",
          emphasis ? "text-destructive" : "text-foreground",
        )}
      >
        {children}
      </span>
    </div>
  );
}
