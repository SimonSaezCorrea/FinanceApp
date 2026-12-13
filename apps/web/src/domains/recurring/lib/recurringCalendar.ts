import type { recurring } from "@finance/contracts";

const dayKey = (d: Date) =>
  d.getUTCFullYear() * 10_000 + (d.getUTCMonth() + 1) * 100 + d.getUTCDate();

/**
 * Days (1-31) of `year`/`month` (0-based) on which a running series charges.
 * Steps forward from the anchor exactly like the API's `nextDue` (UTC, from
 * the previous occurrence), so the calendar never disagrees with `nextDueAt`.
 * Paused and finished series charge nothing.
 */
export function occurrencesInMonth(
  r: recurring.RecurringExpense,
  year: number,
  month: number,
): number[] {
  if (r.status !== "ACTIVE") return [];
  const step = Math.max(1, r.interval);
  const monthEnd = Date.UTC(year, month + 1, 1);
  const endKey = r.endDate ? dayKey(new Date(r.endDate)) : null;
  const d = new Date(r.anchorDate);
  const days: number[] = [];
  for (let i = 0; i < 20_000 && d.getTime() < monthEnd; i++) {
    if (endKey !== null && dayKey(d) > endKey) break;
    if (d.getUTCFullYear() === year && d.getUTCMonth() === month) days.push(d.getUTCDate());
    if (r.frequency === "WEEKLY") d.setUTCDate(d.getUTCDate() + 7 * step);
    else if (r.frequency === "MONTHLY") d.setUTCMonth(d.getUTCMonth() + step);
    else d.setUTCFullYear(d.getUTCFullYear() + step);
  }
  return days;
}

export interface CalendarCell {
  /** Day of the month, or `null` for the padding cells around it. */
  day: number | null;
  charges: recurring.RecurringExpense[];
}

/** Monday-first grid of whole weeks covering the month. */
export function monthCells(
  list: recurring.RecurringExpense[],
  year: number,
  month: number,
): CalendarCell[] {
  const lead = (new Date(Date.UTC(year, month, 1)).getUTCDay() + 6) % 7;
  const total = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const byDay = new Map<number, recurring.RecurringExpense[]>();
  for (const r of list) {
    for (const day of occurrencesInMonth(r, year, month)) {
      byDay.set(day, [...(byDay.get(day) ?? []), r]);
    }
  }
  const cells: CalendarCell[] = [];
  for (let i = 0; i < Math.ceil((lead + total) / 7) * 7; i++) {
    const day = i - lead + 1;
    cells.push(
      day < 1 || day > total ? { day: null, charges: [] } : { day, charges: byDay.get(day) ?? [] },
    );
  }
  return cells;
}
