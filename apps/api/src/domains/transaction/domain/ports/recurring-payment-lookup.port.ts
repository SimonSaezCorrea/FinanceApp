export const RECURRING_PAYMENT_LOOKUP = Symbol("RECURRING_PAYMENT_LOOKUP");

/** Narrow read port over the `transaction` table for `recurring-expense`: was a due date already
 * paid by a movement linked to the series? */
export interface RecurringPaymentLookupPort {
  /** Any movement of the series dated in `[from, to)`. */
  existsForSeries(userId: string, seriesId: string, from: Date, to: Date): Promise<boolean>;
}
