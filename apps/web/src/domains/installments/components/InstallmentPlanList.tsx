import type { installments } from "@finance/contracts";
import { formatMoney } from "@finance/money";
import { CreditCard } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { cn } from "@finance/ui/src/shared/lib/cn";
import { CategoryIcon } from "../../reference/components/CategoryIcon";
import { ErrorState } from "../../../shared/ui/states";
import { SwipeRow } from "../../../shared/ui/swipe-row";
import { nextDuePayment, paidCount, progressRatio } from "../lib/installmentMetrics";
import { PlanEmptyRow } from "./PlanEmptyRow";
import { PlanStatusBadge, planStatusText } from "./PlanStatusBadge";

interface InstallmentPlanListProps {
  readonly plans: installments.InstallmentPlan[];
  readonly selectedId: string | null;
  readonly onSelect: (id: string) => void;
  readonly onEdit: (plan: installments.InstallmentPlan) => void;
  readonly onDelete: (id: string) => void;
  /** Shown, inside the same bordered container, when `plans` is empty. */
  readonly emptyTitle: string;
  readonly emptyMessage?: string;
  /** The load's own error, if any — takes over the same spot. `plans` is
   * `[]` whenever this is set. */
  readonly error?: unknown;
  readonly onRetry?: () => void;
}

/**
 * The same one-row-per-plan list, stacked, for when the table's columns no
 * longer fit. On a phone it is exactly Movimientos' own compact row shape —
 * icon, title, ONE subtitle line, trailing amount; the coloured status pill,
 * the progress bar and the remaining figure only earn their room from `sm`
 * up, where there's actually space for them without crowding the row.
 *
 * No chevron: every compact row in this app is already fully tappable, so one
 * would just repeat what the row itself already says.
 *
 * Editar/Eliminar live behind the same swipe-to-reveal gesture Movimientos
 * uses (`SwipeRow`, shared rather than transaction-specific) — a tap still
 * opens the plan.
 */
export function InstallmentPlanList({
  plans,
  selectedId,
  onSelect,
  onEdit,
  onDelete,
  emptyTitle,
  emptyMessage,
  error,
  onRetry,
}: InstallmentPlanListProps) {
  const { t, i18n } = useTranslation();
  // Only one row's swipe panel open at a time — opening another closes the
  // previous one for free, since both read off this single id.
  const [openSwipeId, setOpenSwipeId] = useState<string | null>(null);

  if (plans.length === 0) {
    return (
      <div className="rounded-lg border bg-card">
        {error ? (
          <ErrorState inline error={error} onRetry={onRetry} />
        ) : (
          <PlanEmptyRow title={emptyTitle} message={emptyMessage} />
        )}
      </div>
    );
  }

  const dateLabel = (iso: string) =>
    new Date(iso).toLocaleDateString(i18n.language, { day: "numeric", month: "short" });

  return (
    <ul className="flex flex-col divide-y divide-border rounded-lg border bg-card">
      {plans.map((plan) => {
        const next = nextDuePayment(plan.payments);
        const money = (value: string) =>
          formatMoney(value, { locale: i18n.language, currency: plan.currency });
        // A credit-card plan is charged by its card's statement, never paid one by one.
        const onStatement = !plan.generatesMovementOnPay;
        const overdue = plan.status === "OVERDUE";

        return (
          <li key={plan.id}>
            <SwipeRow
              open={openSwipeId === plan.id}
              onOpenChange={(open) => setOpenSwipeId(open ? plan.id : null)}
              onEdit={() => onEdit(plan)}
              onDelete={() => onDelete(plan.id)}
              onTap={() => onSelect(plan.id)}
            >
              <div
                aria-current={selectedId === plan.id ? "true" : undefined}
                className={cn(
                  "flex w-full flex-col gap-2.5 p-4 text-left transition-colors hover:bg-muted/40",
                  selectedId === plan.id && "bg-accent/5",
                  overdue && "border-l-2 border-l-destructive",
                )}
              >
                <div className="flex w-full items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-chip text-muted-foreground">
                    <CategoryIcon categoryId={plan.categoryId} className="h-4 w-4" />
                  </span>

                  <span className="flex min-w-0 flex-1 flex-col gap-1">
                    <span className="truncate font-medium text-foreground">{plan.title}</span>

                    {/* Phone: one plain line, progress and status. */}
                    <span
                      className={cn(
                        "truncate text-xs sm:hidden",
                        overdue ? "text-warning" : "text-muted-foreground",
                      )}
                    >
                      {t("installments.list.progressAndStatus", {
                        paid: paidCount(plan),
                        total: plan.installmentCount,
                        status: planStatusText(plan.status, plan.nextDueDate, t, i18n.language),
                      })}
                    </span>

                    {/* Tablet and up: the badge, the fraction and a bar that takes the room the row leaves. */}
                    <span className="hidden items-center gap-2 sm:flex sm:max-w-md">
                      <PlanStatusBadge status={plan.status} nextDueDate={plan.nextDueDate} />
                      <span className="whitespace-nowrap text-xs tabular-nums text-muted-foreground">
                        {paidCount(plan)}/{plan.installmentCount}
                      </span>
                      <span className="h-1.5 min-w-16 flex-1 overflow-hidden rounded-full bg-track">
                        <span
                          className="block h-full rounded-full bg-primary"
                          style={{ width: `${Math.round(progressRatio(plan) * 100)}%` }}
                        />
                      </span>
                    </span>

                    {/* Spec 014, FR-019 + proposal 3: say who charges it. */}
                    {onStatement && (
                      <span className="hidden items-center gap-1.5 truncate text-xs text-muted-foreground sm:flex">
                        <CreditCard className="h-3 w-3 shrink-0" aria-hidden />
                        {t("installments.list.chargedOnStatement")}
                        {plan.billedCount > 0 &&
                          ` · ${t("installments.counters.billed", { count: plan.billedCount })}`}
                        {plan.scheduledCount > 0 &&
                          ` · ${t("installments.counters.scheduled", { count: plan.scheduledCount })}`}
                      </span>
                    )}
                  </span>

                  {/* Tablet: when it falls due, in its own column. */}
                  <span className="hidden w-20 shrink-0 text-sm tabular-nums sm:block">
                    {plan.nextDueDate ? (
                      <span className={cn("whitespace-nowrap", overdue && "text-warning")}>
                        {dateLabel(plan.nextDueDate)}
                      </span>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </span>

                  <span className="flex shrink-0 flex-col items-end gap-0.5">
                    <span
                      className={cn(
                        "whitespace-nowrap font-medium tabular-nums",
                        next ? "text-destructive" : "text-muted-foreground",
                      )}
                    >
                      {next ? `−${money(next.dueAmount)}` : "—"}
                    </span>
                    {/* Phone: the date under the amount; tablet: what is left. */}
                    <span className="flex items-center gap-1 whitespace-nowrap text-xs tabular-nums text-muted-foreground sm:hidden">
                      {onStatement && (
                        <CreditCard
                          className="h-3 w-3"
                          aria-label={t("installments.list.chargedOnStatement")}
                        />
                      )}
                      {plan.nextDueDate ? dateLabel(plan.nextDueDate) : t("installments.list.done")}
                    </span>
                    <span className="hidden whitespace-nowrap text-xs tabular-nums text-muted-foreground sm:inline">
                      {t("installments.list.remaining", { amount: money(plan.remainingAmount) })}
                    </span>
                  </span>
                </div>

                {/* Phone: the progress as a hairline inside the row. */}
                <span className="h-1 w-full overflow-hidden rounded-full bg-track sm:hidden">
                  <span
                    className="block h-full rounded-full bg-primary"
                    style={{ width: `${Math.round(progressRatio(plan) * 100)}%` }}
                  />
                </span>
              </div>
            </SwipeRow>
          </li>
        );
      })}
    </ul>
  );
}
