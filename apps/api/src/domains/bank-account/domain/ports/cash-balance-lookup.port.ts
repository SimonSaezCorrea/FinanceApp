export const CASH_BALANCE_LOOKUP = Symbol("CASH_BALANCE_LOOKUP");

/** Narrow read over the `bank-account` table: what the user's accounts hold in cash today. */
export interface CashBalanceLookupPort {
  /** `currentBalance` by account id. An account that isn't the user's, or a credit card account
   * (it has a credit pool, not cash), is absent. */
  cashBalances(userId: string, accountIds: readonly string[]): Promise<Map<string, string>>;
}
