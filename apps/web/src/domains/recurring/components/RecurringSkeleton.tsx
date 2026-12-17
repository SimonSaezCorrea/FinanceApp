import { Zap } from "lucide-react";
import { useTranslation } from "react-i18next";

import { cn } from "@finance/ui/src/shared/lib/cn";
import { Skeleton, SkeletonScreen } from "../../../shared/ui/skeleton";
import { COLUMNS } from "./RecurringTable";

/** One placeholder row, matching `RecurringShareList`'s shape (name, per month, bar under). */
function RecurringRowSkeleton() {
  return (
    <li className="flex flex-col gap-2 border-b border-border px-4 py-3 last:border-b-0">
      <div className="flex items-center gap-3">
        <Skeleton className="h-8 w-8 shrink-0 rounded-full" />
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <Skeleton className="h-[15px] w-32" />
          <Skeleton className="h-[11px] w-40" />
        </div>
        <Skeleton className="h-[15px] w-16 shrink-0" />
      </div>
      <Skeleton className="ml-11 h-2 w-3/5 rounded-full" />
    </li>
  );
}

/**
 * Loading shape of the Recurrentes view. Only the FIGURES are unknown yet —
 * the total card's own label, the auto-generation strip and the group
 * headings are ours, fixed, and never depend on the response, so they render
 * for real (same convention as `InstallmentsSkeleton`); only the amounts/rows
 * shimmer. Two placeholder groups stand in for "however many periodicities
 * end up populated" — the real count isn't known until the response lands.
 */
export function RecurringSkeleton({
  label,
  wide = false,
}: Readonly<{ label: string; wide?: boolean }>) {
  const { t } = useTranslation();

  return (
    <SkeletonScreen label={label} className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-6 rounded-[9.6px] border border-border bg-card p-[22px_24px]">
        <div className="flex flex-col gap-1">
          <span className="text-xs text-muted-foreground">{t("recurring.total.label")}</span>
          <Skeleton className="h-[34px] w-32" />
        </div>
        <div className="flex min-w-[280px] flex-1 flex-col gap-2">
          <Skeleton className="h-[10px] w-full rounded-full" />
        </div>
      </div>

      <div className="flex items-center justify-between gap-4 rounded-[9.6px] border border-border bg-card p-[12px_18px] text-[13px] text-muted-foreground max-sm:flex-col max-sm:items-start">
        <span className="flex items-center gap-2">
          <Zap className="h-[15px] w-[15px] text-success" aria-hidden />
          {t("recurring.autoGeneration.message")}
        </span>
      </div>

      {wide ? (
        <div className="overflow-hidden rounded-[9.6px] border border-border bg-card shadow-[0_1px_2px_rgba(0,0,0,.28)]">
          <div
            className={cn(
              "grid items-center gap-3 bg-muted/50 px-4 py-2.5 text-xs font-semibold uppercase tracking-[0.06em] text-muted-foreground",
              COLUMNS,
            )}
          >
            <span>{t("recurring.table.name")}</span>
            <span>{t("recurring.table.frequency")}</span>
            <span>{t("recurring.table.account")}</span>
            <span>{t("recurring.table.next")}</span>
            <span className="text-right">{t("recurring.table.amount")}</span>
            <span className="text-right">{t("recurring.table.perMonth")}</span>
            <span className="text-center">{t("recurring.table.active")}</span>
            <span className="sr-only">{t("recurring.table.actions")}</span>
          </div>
          {Array.from({ length: 5 }, (_, i) => (
            <div
              key={i}
              className={cn("grid items-center gap-3 border-t border-border px-4 py-2.5", COLUMNS)}
            >
              <span className="flex items-center gap-3">
                <Skeleton className="h-8 w-8 shrink-0 rounded-full" />
                <Skeleton className="h-[14px] w-28" />
              </span>
              <Skeleton className="h-[14px] w-16" />
              <Skeleton className="h-[14px] w-24" />
              <Skeleton className="h-[14px] w-28" />
              <Skeleton className="ml-auto h-[14px] w-16" />
              <Skeleton className="ml-auto h-[14px] w-16" />
              <Skeleton className="mx-auto h-5 w-9 rounded-full" />
              <span />
            </div>
          ))}
        </div>
      ) : (
        <div className="overflow-hidden rounded-[9.6px] border border-border bg-card shadow-[0_1px_2px_rgba(0,0,0,.28)]">
          <ul>
            {Array.from({ length: 4 }, (_, i) => (
              <RecurringRowSkeleton key={i} />
            ))}
          </ul>
        </div>
      )}
    </SkeletonScreen>
  );
}
