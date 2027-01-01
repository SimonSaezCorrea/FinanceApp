export const LATER_CASH_LOOKUP = Symbol("LATER_CASH_LOOKUP");

/** Narrow read over the `transaction` table for the balance an account had after a movement. */
export interface LaterCashLookupPort {
  /**
   * By movement id, the cash its account moved AFTER it: Σ income − Σ expense of that account's
   * newer movements, in the order the list shows (`occurredAt`, then `id`, newest first).
   * Movements made with `creditCardIds` count zero (`cashDelta`'s rule). Every movement of the
   * account counts, whatever the list is filtered by.
   */
  cashMovedAfter(
    userId: string,
    input: {
      transactionIds: readonly string[];
      accountIds: readonly string[];
      creditCardIds: readonly string[];
      /** The oldest of `transactionIds`: nothing before it can matter. */
      since: Date;
    },
  ): Promise<Map<string, string>>;
}
