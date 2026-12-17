import { ChevronDown, ChevronRight } from "lucide-react";
import type { TFunction } from "i18next";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import type { debts } from "@finance/contracts";
import { formatMoney } from "@finance/money";

import { cn } from "@finance/ui/src/shared/lib/cn";
import { useElementWidth } from "../../../shared/lib/useElementWidth";
import { ErrorState } from "../../../shared/ui/states";
import { SwipeRow } from "../../../shared/ui/swipe-row";
import { groupDebts, type DebtGroup } from "../lib/debtGroups";
import {
  calcRemaining,
  dueInfo,
  formatDebtDate,
  initials,
  isOverdue,
  leftAmount,
  paidPercent,
} from "../lib/debtMetrics";
import { hasPartialInstallment } from "../lib/debtSchedule";
import { DebtEmptyRow } from "./DebtEmptyRow";

/**
 * Container width from which a row has room for its own progress, pending and due
 * columns (a tablet) instead of stacking them (a phone). Measured on the list itself:
 * the sidebar can take ~160px from the same viewport.
 */
export const DEBT_LIST_WIDE_MIN_WIDTH = 520;

const WIDE_GRID = "grid-cols-[minmax(0,1fr)_92px_112px_128px_16px]";

interface DebtListProps {
  readonly debts: debts.Debt[];
  readonly onSelect: (id: string) => void;
  readonly onEdit: (debt: debts.Debt) => void;
  readonly onDelete: (id: string) => void;
  readonly emptyTitle: string;
  readonly emptyMessage?: string;
  readonly error?: unknown;
  readonly onRetry?: () => void;
}

interface Ctx {
  readonly t: TFunction;
  readonly locale: string;
  readonly now: Date;
  readonly wide: boolean;
}

interface DueText {
  /** The whole line, for a phone. */
  readonly note: string;
  /** First and second short lines, for a row with a due column. */
  readonly first: string;
  readonly second: string | null;
  readonly overdue: boolean;
}

function relativeDue(debt: debts.Debt, overdue: boolean, { t, now }: Ctx): string {
  const days = dueInfo(debt.dueAt, now).days ?? 0;
  if (overdue) return t("debts.due.agoDays", { count: days });
  if (days === 0) return t("debts.due.today");
  return t("debts.due.inDays", { count: days });
}

/** What a debt says about its date: closed debts say when they closed, open ones how far the date is. */
function describeDue(debt: debts.Debt, ctx: Ctx): DueText {
  const { t, locale, now } = ctx;
  if (debt.settledAt !== null) {
    const line = t("debts.card.settledOn", { date: formatDebtDate(debt.settledAt, locale) });
    return { note: line, first: line, second: null, overdue: false };
  }
  if (debt.writtenOffAt !== null) {
    const line = t(`debts.writeOff.on.${debt.direction}`, {
      date: formatDebtDate(debt.writtenOffAt, locale),
    });
    return { note: line, first: line, second: null, overdue: false };
  }
  if (!debt.dueAt) {
    const none = t("debts.due.noDate");
    return { note: none, first: none, second: null, overdue: false };
  }
  const overdue = isOverdue(debt, now);
  const relative = relativeDue(debt, overdue, ctx);
  const first = overdue
    ? t("debts.due.overdue")
    : new Date(debt.dueAt).toLocaleDateString(locale, { day: "numeric", month: "short" });
  return { note: relative, first, second: relative, overdue };
}

function progressLabel(debt: debts.Debt, t: TFunction): string {
  if (debt.settledAt !== null) return t("debts.table.progressPaid");
  if (debt.totalInstallments > 1) {
    return hasPartialInstallment(debt)
      ? t("debts.table.progressPartial", {
          paid: debt.paidInstallments,
          total: debt.totalInstallments,
        })
      : t("debts.list.installments", {
          paid: debt.paidInstallments,
          total: debt.totalInstallments,
        });
  }
  return t("debts.list.singlePayment");
}

/** "Entradas concierto · Te deben": the concept (when there is one) plus how it is paid. */
function metaLine(debt: debts.Debt, t: TFunction): string {
  return [
    debt.title,
    debt.totalInstallments > 1
      ? t("debts.list.installments", {
          paid: debt.paidInstallments,
          total: debt.totalInstallments,
        })
      : t(`debts.direction.${debt.direction}`),
  ]
    .filter(Boolean)
    .join(" · ");
}

function Avatar({ name, owedToYou }: { name: string; owedToYou: boolean }) {
  return (
    <span
      className={cn(
        "flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-semibold",
        owedToYou ? "bg-success/20 text-success" : "bg-destructive/20 text-destructive",
      )}
    >
      {initials(name)}
    </span>
  );
}

function amountTone(owedToYou: boolean, struck?: boolean): string {
  if (struck) return "font-medium text-muted-foreground line-through";
  return owedToYou ? "text-success" : "text-destructive";
}

const sign = (owedToYou: boolean) => (owedToYou ? "+" : "−");

function Amount({
  amount,
  currency,
  owedToYou,
  struck,
  locale,
}: {
  amount: string;
  currency: string;
  owedToYou: boolean;
  struck?: boolean;
  locale: string;
}) {
  return (
    <span
      className={cn(
        "whitespace-nowrap text-[15px] font-semibold tabular-nums",
        amountTone(owedToYou, struck),
      )}
    >
      {struck ? "" : sign(owedToYou)}
      {formatMoney(amount, { locale, currency })}
    </span>
  );
}

function DueColumn({ due }: { due: DueText }) {
  return (
    <span className="flex flex-col text-[13px] leading-tight">
      <span className={cn(due.overdue ? "font-medium text-warning" : "text-foreground")}>
        {due.first}
      </span>
      {due.second ? (
        <span className={cn("text-xs", due.overdue ? "text-warning" : "text-muted-foreground")}>
          {due.second}
        </span>
      ) : null}
    </span>
  );
}

function Fill({ debt, className }: { debt: debts.Debt; className: string }) {
  return (
    <span className={cn("overflow-hidden rounded-full bg-track", className)} aria-hidden>
      <span
        className={cn(
          "block h-full rounded-full",
          debt.writtenOffAt !== null ? "bg-muted-foreground/40" : "bg-primary",
        )}
        style={{ width: `${paidPercent(debt)}%` }}
      />
    </span>
  );
}

/** Concept and how it is paid; inside a group the person is already named above, so the concept leads. */
function rowTexts(debt: debts.Debt, t: TFunction, nested: boolean) {
  if (!nested) return { title: debt.counterparty, meta: metaLine(debt, t) };
  const installments =
    debt.totalInstallments > 1
      ? t("debts.list.installments", { paid: debt.paidInstallments, total: debt.totalInstallments })
      : null;
  return { title: debt.title ?? t("debts.detail.noTitle"), meta: installments };
}

interface RowProps {
  readonly debt: debts.Debt;
  readonly ctx: Ctx;
  readonly nested: boolean;
}

function RowPerson({ debt, ctx, nested }: RowProps) {
  const { title, meta } = rowTexts(debt, ctx.t, nested);
  return (
    <span className="flex min-w-0 items-center gap-3">
      {nested ? (
        <span className="w-10 shrink-0" aria-hidden />
      ) : (
        <Avatar name={debt.counterparty} owedToYou={debt.direction === "OWED_TO_YOU"} />
      )}
      <span className="flex min-w-0 flex-1 flex-col">
        <span
          className={cn(
            "truncate font-semibold text-foreground",
            nested ? "text-sm" : "text-[15px] sm:text-base",
          )}
        >
          {title}
        </span>
        {meta ? <span className="truncate text-xs text-muted-foreground">{meta}</span> : null}
      </span>
    </span>
  );
}

function pendingOf(debt: debts.Debt): string {
  return debt.writtenOffAt === null ? leftAmount(debt) : calcRemaining(debt);
}

/** A row with its own progress, pending and due columns (a tablet). */
function WideRow({ debt, ctx, nested }: RowProps) {
  const { t, locale } = ctx;
  const owedToYou = debt.direction === "OWED_TO_YOU";
  return (
    <div
      className={cn(
        "grid min-h-[72px] w-full items-center gap-3.5 border-l-2 px-[18px] py-2.5 text-left transition-colors hover:bg-muted/40",
        WIDE_GRID,
        owedToYou ? "border-l-success" : "border-l-destructive",
        nested && "bg-surface2",
      )}
    >
      <RowPerson debt={debt} ctx={ctx} nested={nested} />
      <span className="flex flex-col gap-1.5">
        <span className="whitespace-nowrap text-xs tabular-nums text-muted-foreground">
          {progressLabel(debt, t)}
        </span>
        <Fill debt={debt} className="h-[5px]" />
      </span>
      <span className="flex flex-col items-end gap-px">
        <Amount
          amount={pendingOf(debt)}
          currency={debt.currency}
          owedToYou={owedToYou}
          struck={debt.writtenOffAt !== null}
          locale={locale}
        />
        <span className="whitespace-nowrap text-xs tabular-nums text-muted-foreground">
          {t("debts.table.ofTotal", {
            total: formatMoney(debt.principal, { locale, currency: debt.currency }),
          })}
        </span>
      </span>
      <DueColumn due={describeDue(debt, ctx)} />
      <ChevronRight className="h-4 w-4 text-muted-foreground" aria-hidden />
    </div>
  );
}

/** The amount over the due date, with the instalments' progress as a hairline (a phone). */
function NarrowRow({ debt, ctx, nested }: RowProps) {
  const owedToYou = debt.direction === "OWED_TO_YOU";
  const due = describeDue(debt, ctx);
  const withProgress = debt.totalInstallments > 1 && !nested;
  return (
    <div
      className={cn(
        "relative flex w-full items-center gap-3 border-l-2 px-3.5 py-2.5 text-left transition-colors hover:bg-muted/40",
        withProgress ? "min-h-[76px] pb-4" : "min-h-[68px]",
        owedToYou ? "border-l-success" : "border-l-destructive",
        nested && "bg-surface2",
      )}
    >
      <RowPerson debt={debt} ctx={ctx} nested={nested} />
      <span className="ml-auto flex shrink-0 flex-col items-end gap-0.5">
        <Amount
          amount={pendingOf(debt)}
          currency={debt.currency}
          owedToYou={owedToYou}
          struck={debt.writtenOffAt !== null}
          locale={ctx.locale}
        />
        <span
          className={cn(
            "whitespace-nowrap text-xs",
            due.overdue ? "font-medium text-warning" : "text-muted-foreground",
          )}
        >
          {due.note}
        </span>
      </span>
      {withProgress ? (
        <Fill debt={debt} className="absolute bottom-[7px] left-[66px] right-3.5 h-[3px]" />
      ) : null}
    </div>
  );
}

function DebtRow(props: RowProps) {
  return props.ctx.wide ? <WideRow {...props} /> : <NarrowRow {...props} />;
}

function GroupHeader({
  group,
  ctx,
  open,
  onToggle,
  panelId,
}: {
  group: DebtGroup;
  ctx: Ctx;
  open: boolean;
  onToggle: () => void;
  panelId: string;
}) {
  const { t, locale, wide } = ctx;
  const owedToYou = group.direction === "OWED_TO_YOU";
  const count = t("debts.group.count", { count: group.debts.length });
  const due = describeDue({ ...group.debts[0]!, dueAt: group.nextDueAt }, ctx);
  const Chevron = open ? ChevronDown : ChevronRight;

  return (
    <button
      type="button"
      aria-expanded={open}
      aria-controls={panelId}
      aria-label={t(open ? "debts.group.collapse" : "debts.group.expand", {
        name: group.counterparty,
      })}
      onClick={onToggle}
      className={cn(
        "w-full border-l-2 px-3.5 py-2.5 text-left transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
        wide ? cn("grid items-center gap-3.5 px-[18px]", WIDE_GRID) : "flex items-center gap-3",
        wide ? "min-h-[72px]" : "min-h-[68px]",
        owedToYou ? "border-l-success" : "border-l-destructive",
      )}
    >
      <span className="flex min-w-0 items-center gap-3">
        <Avatar name={group.counterparty} owedToYou={owedToYou} />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-[15px] font-semibold text-foreground sm:text-base">
            {group.counterparty}
          </span>
          <span className="truncate text-xs text-muted-foreground">
            {wide
              ? t(`debts.direction.${group.direction}`)
              : `${count} · ${t(`debts.direction.${group.direction}`)}`}
          </span>
        </span>
      </span>
      {wide ? (
        <>
          <span className="whitespace-nowrap text-xs text-muted-foreground">{count}</span>
          <span className="flex justify-end">
            <Amount
              amount={group.total}
              currency={group.currency}
              owedToYou={owedToYou}
              locale={locale}
            />
          </span>
          <DueColumn due={due} />
          <Chevron className="h-4 w-4 text-muted-foreground" aria-hidden />
        </>
      ) : (
        <>
          <span className="ml-auto flex shrink-0 flex-col items-end gap-0.5">
            <Amount
              amount={group.total}
              currency={group.currency}
              owedToYou={owedToYou}
              locale={locale}
            />
            <span
              className={cn(
                "whitespace-nowrap text-xs",
                due.overdue ? "font-medium text-warning" : "text-muted-foreground",
              )}
            >
              {due.note}
            </span>
          </span>
          <Chevron className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
        </>
      )}
    </button>
  );
}

/**
 * The narrow-container form of the list, for a tablet and a phone. A tap opens the
 * detail panel; Editar/Eliminar live behind the same swipe-to-reveal gesture
 * Cuotas/Movimientos already use (`SwipeRow`) — "Registrar abono" stays detail-only
 * since the gesture only ever exposes edit/delete.
 *
 * Someone with several open debts in the same direction and currency is ONE line with
 * the total (`groupDebts`), opened to show each debt: the same person three times is
 * what made this list long. A row has two forms by the list's own width
 * (`DEBT_LIST_WIDE_MIN_WIDTH`): a tablet gives it progress, pending and due columns;
 * a phone stacks the amount over the due date, with the instalments' progress as a
 * hairline under the row.
 */
export function DebtList({
  debts: list,
  onSelect,
  onEdit,
  onDelete,
  emptyTitle,
  emptyMessage,
  error,
  onRetry,
}: DebtListProps) {
  const { t, i18n } = useTranslation();
  const [ref, width] = useElementWidth();
  const [openSwipeId, setOpenSwipeId] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());
  const now = new Date();
  const wide = width !== null && width >= DEBT_LIST_WIDE_MIN_WIDTH;
  const ctx: Ctx = { t, locale: i18n.language, now, wide };
  const items = useMemo(() => groupDebts(list), [list]);

  if (list.length === 0) {
    return (
      <div ref={ref} className="rounded-[9.6px] border bg-card">
        {error ? (
          <ErrorState inline error={error} onRetry={onRetry} />
        ) : (
          <DebtEmptyRow title={emptyTitle} message={emptyMessage} />
        )}
      </div>
    );
  }

  const swipeable = (debt: debts.Debt, nested = false) => (
    <SwipeRow
      open={openSwipeId === debt.id}
      onOpenChange={(open) => setOpenSwipeId(open ? debt.id : null)}
      onEdit={() => onEdit(debt)}
      onDelete={() => onDelete(debt.id)}
      onTap={() => onSelect(debt.id)}
    >
      <DebtRow debt={debt} ctx={ctx} nested={nested} />
    </SwipeRow>
  );

  return (
    <div ref={ref} className="overflow-hidden rounded-[9.6px] border bg-card">
      {wide ? (
        <div
          className={cn(
            "grid items-center gap-3.5 bg-muted/50 px-[18px] py-2.5 text-xs font-semibold uppercase tracking-[0.06em] text-muted-foreground",
            WIDE_GRID,
          )}
        >
          <span>{t("debts.table.person")}</span>
          <span>{t("debts.table.progress")}</span>
          <span className="text-right">{t("debts.table.pending")}</span>
          <span>{t("debts.table.due")}</span>
          <span />
        </div>
      ) : null}
      <ul className="flex flex-col divide-y divide-border">
        {items.map((item) => {
          if (item.kind === "debt") return <li key={item.debt.id}>{swipeable(item.debt)}</li>;

          const { group } = item;
          const open = expanded.has(group.key);
          const panelId = `debt-group-${group.debts[0]!.id}`;
          return (
            <li key={group.key}>
              <GroupHeader
                group={group}
                ctx={ctx}
                open={open}
                panelId={panelId}
                onToggle={() =>
                  setExpanded((prev) => {
                    const next = new Set(prev);
                    if (next.has(group.key)) next.delete(group.key);
                    else next.add(group.key);
                    return next;
                  })
                }
              />
              {open ? (
                <ul
                  id={panelId}
                  className="flex flex-col divide-y divide-border border-t border-border"
                >
                  {group.debts.map((debt) => (
                    <li key={debt.id}>{swipeable(debt, true)}</li>
                  ))}
                </ul>
              ) : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
