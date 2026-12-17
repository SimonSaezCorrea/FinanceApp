import { useState } from "react";
import { useTranslation } from "react-i18next";

import type { accounts as accountsContract, recurring } from "@finance/contracts";
import { formatMoney } from "@finance/money";

import { cn } from "@finance/ui/src/shared/lib/cn";
import { CategoryIcon } from "../../reference/components/CategoryIcon";
import { SwipeRow } from "../../../shared/ui/swipe-row";
import { Switch } from "../../../shared/ui/switch";
import {
  dueNote,
  formatLongDate,
  formatShortDate,
  isOverdue,
  monthlyAmount,
  sharePercent,
} from "../lib/recurringMetrics";
import { SectionBar } from "./RecurringTable";

/** Container width from which the row has room for its bar column beside the name. */
export const SHARE_COLUMNS_MIN_WIDTH = 520;

interface Props {
  readonly active: recurring.RecurringExpense[];
  readonly paused: recurring.RecurringExpense[];
  readonly finished: recurring.RecurringExpense[];
  readonly accounts: accountsContract.BankAccount[];
  /** Each running series' weight in its month, in percent (see `monthShares`). */
  readonly shares: ReadonlyMap<string, number>;
  /** Bar beside the name (tablet) instead of under it (phone). */
  readonly columns: boolean;
  readonly onSelect: (r: recurring.RecurringExpense) => void;
  readonly onTogglePause: (r: recurring.RecurringExpense) => void;
  readonly onEdit: (r: recurring.RecurringExpense) => void;
  readonly onDelete: (r: recurring.RecurringExpense) => void;
}

/**
 * Tablet and phone list of the fixed expenses: ONE list ordered by how much each
 * one weighs in the month, each row with a bar and its percentage, so the figure
 * of "Comprometido al mes" can be read apart row by row. Name, what it charges
 * each time and when it is next due on the left; what that is per month on the
 * right, with the on/off switch. Paused and finished series follow, dimmed.
 * (The wide layout keeps `RecurringTable`.)
 */
export function RecurringShareList({
  active,
  paused,
  finished,
  accounts,
  shares,
  columns,
  onSelect,
  onTogglePause,
  onEdit,
  onDelete,
}: Props) {
  const { t } = useTranslation();
  const [showFinished, setShowFinished] = useState(false);
  // Only one row's swipe panel open at a time: opening another closes the previous one.
  const [openSwipeId, setOpenSwipeId] = useState<string | null>(null);

  const byWeight = [...active].sort(
    (a, b) =>
      (shares.get(b.id) ?? 0) - (shares.get(a.id) ?? 0) ||
      (a.nextDueAt ?? "").localeCompare(b.nextDueAt ?? ""),
  );
  const row = (r: recurring.RecurringExpense, state: "active" | "paused" | "finished") => (
    <ShareRow
      key={r.id}
      r={r}
      state={state}
      columns={columns}
      accountName={accounts.find((a) => a.id === r.bankAccountId)?.name ?? null}
      share={shares.get(r.id) ?? null}
      swipeOpen={openSwipeId === r.id}
      onSwipeOpenChange={(open) => setOpenSwipeId(open ? r.id : null)}
      onSelect={() => onSelect(r)}
      onTogglePause={() => onTogglePause(r)}
      onEdit={() => onEdit(r)}
      onDelete={() => onDelete(r)}
    />
  );

  return (
    <div className="overflow-hidden rounded-[9.6px] border border-border bg-card shadow-[0_1px_2px_rgba(0,0,0,.28)]">
      {columns ? (
        <div
          className={cn(
            "grid items-center gap-3 bg-muted/50 px-4 py-2.5 text-xs font-semibold uppercase tracking-[0.06em] text-muted-foreground",
            COLUMNS,
          )}
        >
          <span>{t("recurring.table.name")}</span>
          <span>{t("recurring.share.weight")}</span>
          <span className="text-right">{t("recurring.table.perMonth")}</span>
          <span className="sr-only">{t("recurring.table.active")}</span>
        </div>
      ) : null}

      <ul>{byWeight.map((r) => row(r, "active"))}</ul>

      {paused.length > 0 ? (
        <>
          <SectionBar label={t("recurring.groups.PAUSED")} count={paused.length} />
          <ul>{paused.map((r) => row(r, "paused"))}</ul>
        </>
      ) : null}

      {finished.length > 0 ? (
        <>
          <SectionBar
            label={t("recurring.groups.FINISHED")}
            count={finished.length}
            toggle={{
              open: showFinished,
              onToggle: () => setShowFinished((v) => !v),
              labelOpen: t("recurring.table.hide"),
              labelClosed: t("recurring.table.show"),
            }}
          />
          {showFinished ? <ul>{finished.map((r) => row(r, "finished"))}</ul> : null}
        </>
      ) : null}
    </div>
  );
}

const COLUMNS = "grid-cols-[minmax(0,1fr)_168px_88px_44px]";

function ShareRow({
  r,
  state,
  columns,
  accountName,
  share,
  swipeOpen,
  onSwipeOpenChange,
  onSelect,
  onTogglePause,
  onEdit,
  onDelete,
}: {
  r: recurring.RecurringExpense;
  state: "active" | "paused" | "finished";
  columns: boolean;
  accountName: string | null;
  share: number | null;
  swipeOpen: boolean;
  onSwipeOpenChange: (open: boolean) => void;
  onSelect: () => void;
  onTogglePause: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const { t, i18n } = useTranslation();
  const dimmed = state !== "active";
  const overdue = isOverdue(r);
  const money = (value: string) =>
    formatMoney(value, { locale: i18n.language, currency: r.currency });
  const frequency = t(`common.frequency.${r.frequency}`).toLowerCase();

  let meta: string;
  if (state === "finished") {
    meta = t("recurring.share.finishedMeta", {
      amount: money(r.amount),
      date: formatLongDate(r.endDate ?? r.updatedAt, i18n.language),
    });
  } else if (state === "paused") {
    meta = t("recurring.share.pausedMeta", {
      amount: money(r.amount),
      date: formatLongDate(r.updatedAt, i18n.language),
    });
  } else if (r.nextDueAt) {
    const { days } = dueNote(r.nextDueAt);
    const when = overdue
      ? t("recurring.table.overdue")
      : days === 0
        ? t("recurring.due.today")
        : days === 1
          ? t("recurring.due.tomorrow")
          : t("recurring.due.inDays", { count: days });
    meta = [money(r.amount), frequency, formatShortDate(r.nextDueAt, i18n.language), when].join(
      " · ",
    );
  } else {
    meta = [money(r.amount), frequency].join(" · ");
  }

  const percent = share === null ? null : sharePercent(share);
  const bar =
    percent === null ? null : (
      <span className="flex items-center gap-2" aria-label={t("recurring.share.of", { percent })}>
        <span className="h-2 flex-1 overflow-hidden rounded-full bg-track" aria-hidden>
          <span className="block h-full rounded-full bg-primary" style={{ width: `${share}%` }} />
        </span>
        <span className="w-9 text-right text-xs tabular-nums text-muted-foreground">
          {percent}%
        </span>
      </span>
    );
  const nameBlock = (
    <span className="flex min-w-0 items-center gap-3">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-chip text-muted-foreground">
        <CategoryIcon categoryId={r.categoryId} className="h-4 w-4" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-[15px] font-medium text-foreground">{r.label}</span>
        <span
          className={cn(
            "truncate text-xs",
            overdue && !dimmed ? "text-warning" : "text-muted-foreground",
          )}
        >
          {meta}
          {accountName && state === "active" && !columns ? ` · ${accountName}` : ""}
        </span>
      </span>
    </span>
  );
  const perMonth = (
    <span className="flex flex-col items-end text-right">
      <span className="text-[15px] font-medium tabular-nums">{money(monthlyAmount(r))}</span>
      {columns ? null : (
        <span className="text-xs text-muted-foreground">{t("recurring.share.perMonthShort")}</span>
      )}
    </span>
  );
  const toggle =
    state === "finished" ? (
      <span className="h-11 w-11" />
    ) : (
      <span data-swipe-action className="flex h-11 w-11 items-center justify-center">
        <Switch
          checked={r.active}
          onCheckedChange={onTogglePause}
          aria-label={t(r.active ? "recurring.actions.pause" : "recurring.actions.resume")}
        />
      </span>
    );

  return (
    <li className="border-t border-border first:border-t-0">
      <SwipeRow
        open={swipeOpen}
        onOpenChange={onSwipeOpenChange}
        onEdit={onEdit}
        onDelete={onDelete}
        onTap={onSelect}
      >
        <div
          className={cn(
            "cursor-pointer border-l-2 py-2",
            columns ? "px-4" : "pl-3.5 pr-1",
            overdue && !dimmed ? "border-l-warning" : "border-l-transparent",
            dimmed && "opacity-60",
          )}
        >
          {columns ? (
            <div className={cn("grid items-center gap-3", COLUMNS)}>
              {nameBlock}
              {bar ?? <span />}
              {perMonth}
              {toggle}
            </div>
          ) : (
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center gap-2">
                <span className="min-w-0 flex-1">{nameBlock}</span>
                {perMonth}
                {toggle}
              </div>
              {bar ? <div className="pl-11 pr-11">{bar}</div> : null}
            </div>
          )}
        </div>
      </SwipeRow>
    </li>
  );
}
