import { describe, expect, it } from "vitest";

import type { recurring } from "@finance/contracts";

import { monthCells, occurrencesInMonth } from "./recurringCalendar";

const series = (over: Partial<recurring.RecurringExpense>): recurring.RecurringExpense => ({
  id: "r",
  label: "Claro",
  amount: "10000",
  currency: "CLP",
  categoryId: null,
  frequency: "MONTHLY",
  interval: 1,
  anchorDate: "2026-01-17T03:00:00.000Z",
  bankAccountId: null,
  cardId: null,
  active: true,
  endDate: null,
  status: "ACTIVE",
  notes: null,
  nextDueAt: null,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
  ...over,
});

describe("occurrencesInMonth", () => {
  it("monthly charges on the anchor day, never before the anchor", () => {
    expect(occurrencesInMonth(series({}), 2026, 11)).toEqual([17]);
    expect(occurrencesInMonth(series({}), 2025, 11)).toEqual([]);
  });

  it("a series of the 31st charges on a short month's last day and goes back to the 31st", () => {
    const s = series({ anchorDate: "2026-01-31T03:00:00.000Z" });
    expect([1, 2, 3].map((m) => occurrencesInMonth(s, 2026, m))).toEqual([[28], [31], [30]]);
  });

  it("yearly charges only in its month", () => {
    const s = series({ frequency: "YEARLY", anchorDate: "2025-02-02T03:00:00.000Z" });
    expect(occurrencesInMonth(s, 2027, 1)).toEqual([2]);
    expect(occurrencesInMonth(s, 2027, 2)).toEqual([]);
  });

  it("weekly lists every week of the month", () => {
    const s = series({ frequency: "WEEKLY", anchorDate: "2026-12-01T03:00:00.000Z" });
    expect(occurrencesInMonth(s, 2026, 11)).toEqual([1, 8, 15, 22, 29]);
  });

  it("stops after the end date and ignores paused series", () => {
    expect(occurrencesInMonth(series({ endDate: "2026-11-17T03:00:00.000Z" }), 2026, 11)).toEqual(
      [],
    );
    expect(occurrencesInMonth(series({ status: "PAUSED" }), 2026, 11)).toEqual([]);
  });
});

describe("monthCells", () => {
  it("pads to whole Monday-first weeks (1 dic 2026 is a Tuesday)", () => {
    const cells = monthCells([series({})], 2026, 11);
    expect(cells).toHaveLength(35);
    expect(cells[0]?.day).toBeNull();
    expect(cells[1]?.day).toBe(1);
    expect(cells.find((c) => c.day === 17)?.charges).toHaveLength(1);
  });
});
