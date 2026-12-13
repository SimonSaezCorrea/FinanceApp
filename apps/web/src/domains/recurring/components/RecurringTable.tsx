import { Pencil, Search, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import type { accounts as accountsContract, recurring } from "@finance/contracts";
import { formatMoney } from "@finance/money";

import { cn } from "@finance/ui/src/shared/lib/cn";
import { CategoryIcon } from "../../reference/components/CategoryIcon";
import { Segmented } from "../../../shared/ui/segmented";
import { Switch } from "../../../shared/ui/switch";
import {
  dueNote,
  FREQUENCY_ORDER,
  formatLongDate,
  formatShortDate,
  isOverdue,
  monthlyAmount,
} from "../lib/recurringMetrics";

const COLUMNS = "grid-cols-[2.2fr_1fr_1.5fr_1.4fr_1fr_1fr_64px_72px]";

interface Props {
  readonly active: recurring.RecurringExpense[];
  readonly paused: recurring.RecurringExpense[];
  readonly finished: recurring.RecurringExpense[];
  readonly accounts: accountsContract.BankAccount[];
  readonly onSelect: (r: recurring.RecurringExpense) => void;
  readonly onTogglePause: (r: recurring.RecurringExpense) => void;
  readonly onEdit: (r: recurring.RecurringExpense) => void;
  readonly onDelete: (r: recurring.RecurringExpense) => void;
}

type FrequencyFilter = "ALL" | recurring.RecurrenceFrequency;

/**
 * Wide-layout list: ONE table with every column a fixed expense has (what it
 * charges each time, what that is per month, who pays it, when it's next due),
 * search + periodicity filter, and the on/off switch inline. Running series
 * first (by next charge), then paused, then finished — dimmed.
 */
export function RecurringTable({
  active,
  paused,
  finished,
  accounts,
  onSelect,
  onTogglePause,
  onEdit,
  onDelete,
}: Props) {
  const { t } = useTranslation();
  const [query, setQuery] = useState("");
  const [frequency, setFrequency] = useState<FrequencyFilter>("ALL");
  const [showFinished, setShowFinished] = useState(false);

  const accountName = (id: string | null) => accounts.find((a) => a.id === id)?.name ?? "—";
  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (r: recurring.RecurringExpense) =>
      (frequency === "ALL" || r.frequency === frequency) &&
      (q === "" || r.label.toLowerCase().includes(q));
  }, [query, frequency]);

  const activeRows = useMemo(
    () =>
      active.filter(matches).sort((a, b) => (a.nextDueAt ?? "").localeCompare(b.nextDueAt ?? "")),
    [active, matches],
  );
  const pausedRows = useMemo(() => paused.filter(matches), [paused, matches]);
  const finishedRows = useMemo(() => finished.filter(matches), [finished, matches]);
  const empty = activeRows.length + pausedRows.length + finishedRows.length === 0;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <label className="relative min-w-[220px] flex-1 sm:max-w-xs">
          <span className="sr-only">{t("recurring.table.search")}</span>
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("recurring.table.search")}
            className="h-10 w-full rounded-md border border-input bg-card pl-9 pr-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </label>
        <Segmented<FrequencyFilter>
          aria-label={t("recurring.table.frequency")}
          variant="neutral"
          value={frequency}
          onChange={setFrequency}
          options={[
            { value: "ALL", label: t("recurring.table.all") },
            ...FREQUENCY_ORDER.map((f) => ({ value: f, label: t(`recurring.groups.${f}`) })),
          ]}
        />
      </div>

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

        {empty ? (
          <p className="border-t border-border px-4 py-8 text-center text-sm text-muted-foreground">
            {t("recurring.table.noMatch")}
          </p>
        ) : null}

        {activeRows.map((r) => (
          <Row
            key={r.id}
            r={r}
            accountName={accountName(r.bankAccountId)}
            onSelect={onSelect}
            onTogglePause={onTogglePause}
            onEdit={onEdit}
            onDelete={onDelete}
          />
        ))}

        {pausedRows.length > 0 ? (
          <>
            <SectionBar label={t("recurring.groups.PAUSED")} count={pausedRows.length} />
            {pausedRows.map((r) => (
              <Row
                key={r.id}
                r={r}
                accountName={accountName(r.bankAccountId)}
                dimmed
                onSelect={onSelect}
                onTogglePause={onTogglePause}
                onEdit={onEdit}
                onDelete={onDelete}
              />
            ))}
          </>
        ) : null}

        {finishedRows.length > 0 ? (
          <>
            <SectionBar
              label={t("recurring.groups.FINISHED")}
              count={finishedRows.length}
              toggle={{
                open: showFinished,
                onToggle: () => setShowFinished((v) => !v),
                labelOpen: t("recurring.table.hide"),
                labelClosed: t("recurring.table.show"),
              }}
            />
            {showFinished
              ? finishedRows.map((r) => (
                  <Row
                    key={r.id}
                    r={r}
                    accountName={accountName(r.bankAccountId)}
                    dimmed
                    finished
                    onSelect={onSelect}
                    onTogglePause={onTogglePause}
                    onEdit={onEdit}
                    onDelete={onDelete}
                  />
                ))
              : null}
          </>
        ) : null}
      </div>
    </div>
  );
}

function Row({
  r,
  accountName,
  dimmed = false,
  finished: isFinished = false,
  onSelect,
  onTogglePause,
  onEdit,
  onDelete,
}: {
  r: recurring.RecurringExpense;
  accountName: string;
  dimmed?: boolean;
  finished?: boolean;
  onSelect: (r: recurring.RecurringExpense) => void;
  onTogglePause: (r: recurring.RecurringExpense) => void;
  onEdit: (r: recurring.RecurringExpense) => void;
  onDelete: (r: recurring.RecurringExpense) => void;
}) {
  const { t, i18n } = useTranslation();
  const overdue = isOverdue(r);
  let next: string;
  if (isFinished) {
    next = t("recurring.table.lastPayment", {
      date: formatLongDate(r.endDate ?? r.updatedAt, i18n.language),
    });
  } else if (dimmed) {
    next = t("recurring.table.pausedSince", { date: formatLongDate(r.updatedAt, i18n.language) });
  } else if (r.nextDueAt) {
    const { days } = dueNote(r.nextDueAt);
    const note = overdue
      ? t("recurring.table.overdue")
      : days === 0
        ? t("recurring.due.today")
        : days === 1
          ? t("recurring.due.tomorrow")
          : t("recurring.due.inDays", { count: days });
    next = `${formatShortDate(r.nextDueAt, i18n.language)} · ${note}`;
  } else {
    next = "—";
  }
  const money = (value: string) =>
    formatMoney(value, { locale: i18n.language, currency: r.currency });

  return (
    <div
      onClick={() => onSelect(r)}
      className={cn(
        "grid cursor-pointer items-center gap-3 border-t border-border px-4 py-2.5 text-sm transition-colors hover:bg-muted/40",
        COLUMNS,
        dimmed && "opacity-60",
        overdue && !dimmed && "shadow-[inset_2px_0_0_hsl(var(--warning))]",
      )}
    >
      <span className="flex min-w-0 items-center gap-3">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-chip text-muted-foreground">
          <CategoryIcon categoryId={r.categoryId} className="h-4 w-4" />
        </span>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onSelect(r);
          }}
          className="truncate text-left font-medium text-foreground focus-visible:outline-none focus-visible:underline"
        >
          {r.label}
        </button>
      </span>
      <span className="truncate text-muted-foreground">{t(`common.frequency.${r.frequency}`)}</span>
      <span className="truncate text-muted-foreground">{accountName}</span>
      <span
        className={cn("truncate", overdue && !dimmed ? "text-warning" : "text-muted-foreground")}
      >
        {next}
      </span>
      <span className="text-right font-medium tabular-nums">{money(r.amount)}</span>
      <span className="text-right tabular-nums text-muted-foreground">
        {money(monthlyAmount(r))}
      </span>
      <span className="flex justify-center" onClick={(e) => e.stopPropagation()}>
        {isFinished ? null : (
          <Switch
            checked={r.active}
            onCheckedChange={() => onTogglePause(r)}
            aria-label={t(r.active ? "recurring.actions.pause" : "recurring.actions.resume")}
          />
        )}
      </span>
      <span className="flex items-center justify-end gap-0.5" onClick={(e) => e.stopPropagation()}>
        <IconButton label={t("recurring.actions.edit")} onClick={() => onEdit(r)}>
          <Pencil className="h-4 w-4" aria-hidden />
        </IconButton>
        <IconButton label={t("recurring.actions.delete")} onClick={() => onDelete(r)} destructive>
          <Trash2 className="h-4 w-4" aria-hidden />
        </IconButton>
      </span>
    </div>
  );
}

function SectionBar({
  label,
  count,
  toggle,
}: {
  label: string;
  count: number;
  toggle?: { open: boolean; onToggle: () => void; labelOpen: string; labelClosed: string };
}) {
  return (
    <div className="flex items-center justify-between border-t border-border bg-muted/30 px-4 py-2 text-xs font-semibold uppercase tracking-[0.06em] text-muted-foreground">
      <span>
        {label} · {count}
      </span>
      {toggle ? (
        <button
          type="button"
          onClick={toggle.onToggle}
          aria-expanded={toggle.open}
          className="normal-case tracking-normal text-primary hover:underline"
        >
          {toggle.open ? toggle.labelOpen : toggle.labelClosed}
        </button>
      ) : null}
    </div>
  );
}

function IconButton({
  label,
  onClick,
  destructive,
  children,
}: {
  label: string;
  onClick: () => void;
  destructive?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      onClick={onClick}
      className={cn(
        "flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted",
        destructive && "text-destructive hover:bg-destructive/10",
      )}
    >
      {children}
    </button>
  );
}
