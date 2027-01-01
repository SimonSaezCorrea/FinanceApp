import { describe, expect, it } from "vitest";

import {
  RecurringExpense,
  nextDue,
  startOfTodayUTC,
} from "../../../../../src/domains/recurring-expense/domain/recurring-expense.aggregate";

function makeExpense(
  overrides: Partial<Parameters<typeof RecurringExpense.fromPersistence>[0]> = {},
) {
  return RecurringExpense.fromPersistence({
    id: "r1",
    userId: "u1",
    label: "Arriendo",
    amount: "520000",
    currency: "CLP",
    categoryId: "Vivienda",
    frequency: "MONTHLY",
    interval: 1,
    anchorDate: new Date("2026-01-05T00:00:00Z"),
    bankAccountId: null,
    cardId: null,
    active: true,
    endDate: null,
    notes: null,
    autoRecord: false,
    autoRecordedThrough: null,
    autoRecordError: null,
    createdAt: new Date("2026-01-01T00:00:00Z"),
    updatedAt: new Date("2026-01-02T00:00:00Z"),
    ...overrides,
  });
}

describe("nextDue", () => {
  it("returns the anchor when it is still in the future", () => {
    const d = nextDue(
      new Date("2026-07-01T00:00:00Z"),
      "MONTHLY",
      1,
      new Date("2026-06-21T00:00:00Z"),
    );
    expect(d.toISOString()).toBe("2026-07-01T00:00:00.000Z");
  });

  it("steps a monthly anchor forward to the next occurrence on/after today", () => {
    const d = nextDue(
      new Date("2026-01-05T00:00:00Z"),
      "MONTHLY",
      1,
      new Date("2026-06-21T00:00:00Z"),
    );
    expect(d.toISOString()).toBe("2026-07-05T00:00:00.000Z");
  });

  it("handles weekly intervals", () => {
    const d = nextDue(
      new Date("2026-06-01T00:00:00Z"),
      "WEEKLY",
      2,
      new Date("2026-06-21T00:00:00Z"),
    );
    // +2w = Jun 15 (< 21), +2w = Jun 29
    expect(d.toISOString()).toBe("2026-06-29T00:00:00.000Z");
  });

  it("handles yearly", () => {
    const d = nextDue(
      new Date("2024-03-10T00:00:00Z"),
      "YEARLY",
      1,
      new Date("2026-06-21T00:00:00Z"),
    );
    expect(d.toISOString()).toBe("2027-03-10T00:00:00.000Z");
  });
});

describe("startOfTodayUTC", () => {
  it("truncates to midnight UTC", () => {
    expect(startOfTodayUTC(new Date("2026-06-21T15:42:07Z")).toISOString()).toBe(
      "2026-06-21T00:00:00.000Z",
    );
  });
});

describe("RecurringExpense.planCreation", () => {
  it("defaults category/bankAccountId/notes to null and active to true", () => {
    const planned = RecurringExpense.planCreation({
      label: "Arriendo",
      amount: "520000",
      currency: "CLP",
      frequency: "MONTHLY",
      interval: 1,
      anchorDate: new Date("2026-01-05T00:00:00Z"),
    });
    expect(planned.categoryId).toBeNull();
    expect(planned.bankAccountId).toBeNull();
    expect(planned.notes).toBeNull();
    expect(planned.active).toBe(true);
  });

  it("honors an explicit active: false", () => {
    const planned = RecurringExpense.planCreation({
      label: "Arriendo",
      amount: "520000",
      currency: "CLP",
      frequency: "MONTHLY",
      interval: 1,
      anchorDate: new Date("2026-01-05T00:00:00Z"),
      active: false,
    });
    expect(planned.active).toBe(false);
  });
});

describe("RecurringExpense.toContract", () => {
  it("maps money as a fixed decimal string, dates as ISO, and computes nextDueAt", () => {
    const expense = makeExpense();
    const contract = expense.toContract(new Date("2026-06-21T00:00:00Z"));
    expect(contract).toMatchObject({
      id: "r1",
      label: "Arriendo",
      amount: "520000.0000",
      currency: "CLP",
      categoryId: "Vivienda",
      frequency: "MONTHLY",
      interval: 1,
      anchorDate: "2026-01-05T00:00:00.000Z",
      bankAccountId: null,
      active: true,
      endDate: null,
      notes: null,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-02T00:00:00.000Z",
    });
    expect(contract.nextDueAt).toBe("2026-07-05T00:00:00.000Z");
  });
});

describe("RecurringExpense.applyUpdate", () => {
  it("patches only the provided scalar fields", () => {
    const expense = makeExpense();
    expense.applyUpdate({ label: "Arriendo depto", active: false });
    const contract = expense.toContract(new Date("2026-06-21T00:00:00Z"));
    expect(contract.label).toBe("Arriendo depto");
    expect(contract.active).toBe(false);
    expect(contract.amount).toBe("520000.0000");
  });

  it("allows clearing category/notes/bankAccountId back to null", () => {
    const expense = makeExpense({ categoryId: "Vivienda", notes: "x", bankAccountId: "acc1" });
    expense.applyUpdate({ categoryId: null, notes: null, bankAccountId: null });
    const contract = expense.toContract(new Date("2026-06-21T00:00:00Z"));
    expect(contract.categoryId).toBeNull();
    expect(contract.notes).toBeNull();
    expect(contract.bankAccountId).toBeNull();
  });
});

describe("RecurringExpense — end date and status", () => {
  const jan1 = new Date("2026-01-01T00:00:00Z");
  const apr1 = new Date("2026-04-01T00:00:00Z");
  const monthly = (endDate: Date | null, active = true) =>
    makeExpense({ anchorDate: jan1, endDate, active, frequency: "MONTHLY", interval: 1 });

  it("is ACTIVE with a next due date until its last occurrence", () => {
    const contract = monthly(apr1).toContract(new Date("2026-03-15T00:00:00Z"));
    expect(contract.status).toBe("ACTIVE");
    expect(contract.nextDueAt).toBe(apr1.toISOString());
    expect(contract.endDate).toBe(apr1.toISOString());
  });

  it("the last occurrence itself is still due", () => {
    expect(monthly(apr1).toContract(apr1).status).toBe("ACTIVE");
  });

  it("is FINISHED — no next due date — once the last occurrence is behind", () => {
    const contract = monthly(apr1).toContract(new Date("2026-04-02T00:00:00Z"));
    expect(contract.status).toBe("FINISHED");
    expect(contract.nextDueAt).toBeNull();
  });

  it("a paused series is PAUSED; finished wins over paused", () => {
    expect(monthly(null, false).toContract(apr1).status).toBe("PAUSED");
    expect(monthly(apr1, false).toContract(new Date("2026-05-01T00:00:00Z")).status).toBe(
      "FINISHED",
    );
  });

  it("refuses an end before the first occurrence, on create and on update", () => {
    expect(() =>
      RecurringExpense.planCreation({
        label: "Spotify",
        amount: "6990",
        currency: "CLP",
        frequency: "MONTHLY",
        interval: 1,
        anchorDate: apr1,
        endDate: jan1,
      }),
    ).toThrow("RECURRING_END_BEFORE_START");
    const expense = monthly(null);
    expect(() => expense.applyUpdate({ endDate: new Date("2025-12-01T00:00:00Z") })).toThrow(
      "RECURRING_END_BEFORE_START",
    );
    // `null` reopens it.
    const ended = monthly(apr1);
    ended.applyUpdate({ endDate: null });
    expect(ended.toContract(new Date("2026-06-01T00:00:00Z")).status).toBe("ACTIVE");
  });
});

describe("RecurringExpense — recording itself", () => {
  const day = (d: string) => new Date(`${d}T00:00:00.000Z`);
  const days = (e: RecurringExpense, today: string) =>
    e.daysToRecord(day(today)).map((d) => d.toISOString().slice(0, 10));
  const recording = (o: Parameters<typeof makeExpense>[0] = {}) =>
    makeExpense({
      autoRecord: true,
      bankAccountId: "a1",
      autoRecordedThrough: day("2026-06-04"),
      ...o,
    });

  it("is due on its date, not before, and every missed run is caught up", () => {
    expect(days(recording(), "2026-06-04")).toEqual([]);
    expect(days(recording(), "2026-06-05")).toEqual(["2026-06-05"]);
    expect(days(recording(), "2026-08-10")).toEqual(["2026-06-05", "2026-07-05", "2026-08-05"]);
  });

  it("records nothing switched off, paused, without an account or past its last payment", () => {
    expect(days(recording({ autoRecord: false }), "2026-06-05")).toEqual([]);
    expect(days(recording({ active: false }), "2026-06-05")).toEqual([]);
    expect(days(recording({ bankAccountId: null }), "2026-06-05")).toEqual([]);
    expect(days(recording({ endDate: new Date("2026-07-05T04:00:00Z") }), "2026-09-10")).toEqual([
      "2026-06-05",
      "2026-07-05",
    ]);
  });

  it("a series of the 31st charges on the last day of a short month and returns to the 31st", () => {
    const e = recording({
      anchorDate: new Date("2026-01-31T03:00:00Z"),
      autoRecordedThrough: day("2026-01-30"),
    });
    expect(days(e, "2026-04-30")).toEqual(["2026-01-31", "2026-02-28", "2026-03-31", "2026-04-30"]);
  });

  it("a new series starts today: an old first date is never filled in", () => {
    const plan = RecurringExpense.planCreation({
      label: "Arriendo",
      amount: "520000",
      currency: "CLP",
      frequency: "MONTHLY",
      interval: 1,
      anchorDate: new Date("2024-01-05T03:00:00Z"),
      bankAccountId: "a1",
      autoRecord: true,
      today: day("2026-06-05"),
    });
    expect(days(makeExpense(plan), "2026-06-05")).toEqual(["2026-06-05"]);
  });

  it("a year-old monthly series switched on by the migration gets today's date, not the 12 past ones", () => {
    const e = recording({
      anchorDate: new Date("2026-01-01T03:00:00Z"),
      autoRecordedThrough: day("2026-12-31"),
    });
    expect(days(e, "2027-01-01")).toEqual(["2027-01-01"]);
    expect(days(e, "2027-02-01")).toEqual(["2027-01-01", "2027-02-01"]);
  });

  it("resuming, switching on or moving the dates doesn't fill in what went by", () => {
    const stale = { autoRecordedThrough: day("2026-02-05") };
    const resumed = recording({ ...stale, active: false });
    resumed.applyUpdate({ active: true }, day("2026-06-20"));
    expect(resumed.recordingRestarted).toBe(true);
    expect(days(resumed, "2026-07-05")).toEqual(["2026-07-05"]);

    const switchedOn = recording({ autoRecord: false, autoRecordedThrough: null });
    switchedOn.applyUpdate({ autoRecord: true }, day("2026-06-20"));
    expect(days(switchedOn, "2026-07-05")).toEqual(["2026-07-05"]);

    const moved = recording({ autoRecordedThrough: day("2026-06-05") });
    moved.applyUpdate({ anchorDate: new Date("2026-01-20T03:00:00Z") }, day("2026-07-02"));
    expect(days(moved, "2026-07-02")).toEqual([]);
  });

  it("an ordinary edit keeps a date still waiting to be recorded", () => {
    const e = recording({ autoRecordError: "PREPAID_INSUFFICIENT_BALANCE" });
    e.applyUpdate({ amount: "530000" }, day("2026-06-08"));
    expect(e.recordingRestarted).toBe(false);
    expect(days(e, "2026-06-08")).toEqual(["2026-06-05"]);
    expect(e.snapshot().autoRecordError).toBeNull();
  });
});
