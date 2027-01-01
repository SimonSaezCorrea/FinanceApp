import { recurring } from "@finance/contracts";
import { moneyToString } from "@finance/money";

import { RecurringEndBeforeStartError } from "./errors";

export interface RecurringExpenseProps {
  id: string;
  userId: string;
  label: string;
  amount: string;
  currency: string;
  categoryId: string | null;
  frequency: recurring.RecurrenceFrequency;
  interval: number;
  anchorDate: Date;
  bankAccountId: string | null;
  cardId: string | null;
  active: boolean;
  /** Last occurrence (inclusive) of a series that ended; null = open-ended. */
  endDate: Date | null;
  notes: string | null;
  /** Each due date records its own movement on `bankAccountId`. */
  autoRecord: boolean;
  /** Last day (UTC midnight) already taken care of; only later due dates are recorded. */
  autoRecordedThrough: Date | null;
  /** Error code of the last due date that couldn't be recorded. */
  autoRecordError: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export type RecurringExpensePatch = Partial<{
  label: string;
  amount: string;
  currency: string;
  categoryId: string | null;
  frequency: recurring.RecurrenceFrequency;
  interval: number;
  anchorDate: Date;
  bankAccountId: string | null;
  cardId: string | null;
  active: boolean;
  endDate: Date | null;
  notes: string | null;
  autoRecord: boolean;
}>;

/** A brand-new recurring expense, as planned by `RecurringExpense.planCreation`
 * — no `id`/`userId`/timestamps yet (the repository adapter assigns them on
 * insert, `userId` supplied separately to `create(userId, plan)`, same
 * convention as `debts`' `PlannedDebt`). */
export type PlannedRecurringExpense = Omit<
  RecurringExpenseProps,
  "id" | "userId" | "createdAt" | "updatedAt"
>;

/** Next occurrence on/after `from` (see the contract's `occurrenceAt`, which the web's
 * calendar uses too). */
export function nextDue(
  anchor: Date,
  frequency: recurring.RecurrenceFrequency,
  interval: number,
  from: Date,
): Date {
  let n = 0;
  let d = anchor;
  while (d.getTime() < from.getTime() && n < 10_000) {
    n++;
    d = recurring.occurrenceAt(anchor, frequency, interval, n);
  }
  return d;
}

const DAY_MS = 86_400_000;

/** Approximate length of one period, used only to tell which due date a payment is closest to. */
const PERIOD_DAYS: Record<recurring.RecurrenceFrequency, number> = {
  WEEKLY: 7,
  MONTHLY: 30,
  YEARLY: 365,
};

/** The UTC calendar day of an instant, as its midnight. */
function utcDay(d: Date): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

function dayBefore(day: Date): Date {
  return new Date(day.getTime() - DAY_MS);
}

/** Start-of-day (UTC) for `now` — the reference point `nextDueAt` is computed
 * on/after. */
export function startOfTodayUTC(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

/**
 * `RecurringExpense` aggregate: a subscription/rent/periodic payment. Owns
 * the `nextDueAt` computation (`nextDue`, above) that used to live loose in
 * `recurring.service.ts` — the contract's `nextDueAt` is always derived,
 * never persisted. No settle-like state machine: `active`/`notes`/etc. are
 * plain scalar fields patched via `applyUpdate`, mirroring the pre-migration
 * `RecurringService.update`'s partial-patch behavior exactly (including that
 * toggling `active` is just another field in the patch, not a separate
 * invariant-guarded operation).
 */
export class RecurringExpense {
  private constructor(private props: RecurringExpenseProps) {}

  /** `applyUpdate` moved `autoRecordedThrough`. Saving writes that column only then: an edit that
   * read the row before the daily run must not put an older day back. */
  recordingRestarted = false;

  static fromPersistence(props: RecurringExpenseProps): RecurringExpense {
    return new RecurringExpense({ ...props });
  }

  /** Factory Method (FR-008): plans a brand-new recurring expense's persisted
   * shape from validated `CreateRecurringExpense` input — `id`/`createdAt`/
   * `updatedAt` stay a persistence concern. */
  static planCreation(input: {
    label: string;
    amount: string;
    currency: string;
    categoryId?: string;
    frequency: recurring.RecurrenceFrequency;
    interval: number;
    anchorDate: Date;
    bankAccountId?: string;
    cardId?: string;
    active?: boolean;
    endDate?: Date | null;
    notes?: string;
    autoRecord?: boolean;
    /** Today's calendar day (UTC midnight): automatic recording starts with it. */
    today?: Date;
  }): PlannedRecurringExpense {
    RecurringExpense.assertEndNotBeforeStart(input.anchorDate, input.endDate ?? null);
    return {
      label: input.label,
      amount: input.amount,
      currency: input.currency,
      categoryId: input.categoryId ?? null,
      frequency: input.frequency,
      interval: input.interval,
      anchorDate: input.anchorDate,
      bankAccountId: input.bankAccountId ?? null,
      cardId: input.cardId ?? null,
      active: input.active ?? true,
      endDate: input.endDate ?? null,
      notes: input.notes ?? null,
      autoRecord: input.autoRecord ?? false,
      autoRecordedThrough: input.autoRecord
        ? dayBefore(input.today ?? startOfTodayUTC(new Date()))
        : null,
      autoRecordError: null,
    };
  }

  /** `RECURRING_END_BEFORE_START`: a series ends on or after its first occurrence. */
  private static assertEndNotBeforeStart(anchorDate: Date, endDate: Date | null): void {
    if (endDate && endDate.getTime() < anchorDate.getTime()) {
      throw new RecurringEndBeforeStartError();
    }
  }

  get id(): string {
    return this.props.id;
  }
  get userId(): string {
    return this.props.userId;
  }

  private scheduleKey(): string {
    return [this.props.anchorDate.getTime(), this.props.frequency, this.props.interval].join("|");
  }

  /** Whether its due dates are being recorded right now. */
  private get recordsItself(): boolean {
    return this.props.autoRecord && this.props.active && this.props.bankAccountId !== null;
  }

  /** Apply a partial patch to the recurring expense's own scalar fields. Recording that starts
   * (or starts again: resumed, reopened, given an account, moved to other dates) begins with `today`, so the dates
   * that went by meanwhile are never filled in. */
  applyUpdate(patch: RecurringExpensePatch, today: Date = startOfTodayUTC(new Date())): void {
    const wasRecording = this.recordsItself && this.status(today) === "ACTIVE";
    const schedule = this.scheduleKey();
    if (patch.label !== undefined) this.props.label = patch.label;
    if (patch.amount !== undefined) this.props.amount = patch.amount;
    if (patch.currency !== undefined) this.props.currency = patch.currency;
    if (patch.categoryId !== undefined) this.props.categoryId = patch.categoryId;
    if (patch.frequency !== undefined) this.props.frequency = patch.frequency;
    if (patch.interval !== undefined) this.props.interval = patch.interval;
    if (patch.anchorDate !== undefined) this.props.anchorDate = patch.anchorDate;
    if (patch.bankAccountId !== undefined) this.props.bankAccountId = patch.bankAccountId;
    if (patch.cardId !== undefined) this.props.cardId = patch.cardId;
    if (patch.active !== undefined) this.props.active = patch.active;
    if (patch.endDate !== undefined) this.props.endDate = patch.endDate;
    if (patch.notes !== undefined) this.props.notes = patch.notes;
    if (patch.autoRecord !== undefined) this.props.autoRecord = patch.autoRecord;
    RecurringExpense.assertEndNotBeforeStart(this.props.anchorDate, this.props.endDate);
    this.props.autoRecordError = null;
    if (this.recordsItself && (!wasRecording || this.scheduleKey() !== schedule)) {
      const from = dayBefore(today);
      const current = this.props.autoRecordedThrough;
      if (!current || current.getTime() < from.getTime()) {
        this.props.autoRecordedThrough = from;
        this.recordingRestarted = true;
      }
    }
  }

  /**
   * FINISHED once its last occurrence (`endDate`) is behind `today` — the next one
   * would fall after it; PAUSED while switched off; ACTIVE otherwise. Derived on
   * every read so a series ends by itself when its date passes.
   */
  status(today: Date): recurring.RecurringStatus {
    const next = nextDue(this.props.anchorDate, this.props.frequency, this.props.interval, today);
    if (this.props.endDate && next.getTime() > this.props.endDate.getTime()) return "FINISHED";
    return this.props.active ? "ACTIVE" : "PAUSED";
  }

  /**
   * Due dates still to record, oldest first, as calendar days (UTC midnight): after
   * `autoRecordedThrough`, up to `today`, none past `endDate`. An occurrence's day is its UTC
   * date, whatever its hour: the anchor is a local midnight whose UTC hour shifts with DST.
   */
  daysToRecord(today: Date): Date[] {
    if (!this.recordsItself) return [];
    const { anchorDate, frequency, interval, endDate } = this.props;
    const after = (this.props.autoRecordedThrough ?? dayBefore(today)).getTime();
    const last = Math.min(today.getTime(), endDate ? utcDay(endDate).getTime() : Infinity);
    const days: Date[] = [];
    for (let n = 0; n < 20_000; n++) {
      const day = utcDay(recurring.occurrenceAt(anchorDate, frequency, interval, n));
      if (day.getTime() > last) break;
      if (day.getTime() > after) days.push(day);
    }
    return days;
  }

  /** The dates closer to the due date `day` than to the one before or after it: a payment already
   * linked to the series in there is this due date's, paid a few days off. */
  paymentWindow(day: Date): { from: Date; to: Date } {
    const half =
      Math.floor((PERIOD_DAYS[this.props.frequency] * this.props.interval - 1) / 2) * DAY_MS;
    return { from: new Date(day.getTime() - half), to: new Date(day.getTime() + half + DAY_MS) };
  }

  snapshot(): Readonly<RecurringExpenseProps> {
    return this.props;
  }

  toContract(today: Date): recurring.RecurringExpense {
    const status = this.status(today);
    return {
      id: this.props.id,
      label: this.props.label,
      amount: moneyToString(this.props.amount),
      currency: this.props.currency,
      categoryId: this.props.categoryId,
      frequency: this.props.frequency,
      interval: this.props.interval,
      anchorDate: this.props.anchorDate.toISOString(),
      bankAccountId: this.props.bankAccountId,
      cardId: this.props.cardId,
      active: this.props.active,
      endDate: this.props.endDate?.toISOString() ?? null,
      status,
      notes: this.props.notes,
      nextDueAt:
        status === "FINISHED"
          ? null
          : nextDue(
              this.props.anchorDate,
              this.props.frequency,
              this.props.interval,
              today,
            ).toISOString(),
      autoRecord: this.props.autoRecord && this.props.bankAccountId !== null,
      autoRecordError: this.props.autoRecordError,
      createdAt: this.props.createdAt.toISOString(),
      updatedAt: this.props.updatedAt.toISOString(),
    };
  }
}
