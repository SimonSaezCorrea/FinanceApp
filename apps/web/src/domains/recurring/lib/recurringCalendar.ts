import { recurring } from "@finance/contracts";

const dayKey = (d: Date) =>
  d.getUTCFullYear() * 10_000 + (d.getUTCMonth() + 1) * 100 + d.getUTCDate();

/**
 * Days (1-31) of `year`/`month` (0-based) on which a running series charges.
 * Uses the contract's `occurrenceAt`, like the API, so the calendar never
 * disagrees with `nextDueAt` nor with the dates recorded automatically.
 * Paused and finished series charge nothing.
 */
export function occurrencesInMonth(
  r: recurring.RecurringExpense,
  year: number,
  month: number,
): number[] {
  if (r.status !== "ACTIVE") return [];
  const monthEnd = Date.UTC(year, month + 1, 1);
  const endKey = r.endDate ? dayKey(new Date(r.endDate)) : null;
  const anchor = new Date(r.anchorDate);
  const days: number[] = [];
  for (let i = 0; i < 20_000; i++) {
    const d = recurring.occurrenceAt(anchor, r.frequency, r.interval, i);
    if (d.getTime() >= monthEnd) break;
    if (endKey !== null && dayKey(d) > endKey) break;
    if (d.getUTCFullYear() === year && d.getUTCMonth() === month) days.push(d.getUTCDate());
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
