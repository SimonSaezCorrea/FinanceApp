import type { CreditStatement } from "./credit-statement.aggregate";

/**
 * The closed statement whose dates include a movement's — the one it MAY belong to, which only
 * the person can confirm. Null when none does. A statement generated with its close still ahead
 * isn't closed yet for this: it keeps receiving its movements without asking, unless it was already
 * paid. One transferred to another currency is final and never takes anything in.
 */
export function closedStatementFor(
  statements: readonly CreditStatement[],
  currency: string,
  occurredAt: Date,
  now: Date,
): CreditStatement | null {
  return (
    statements.find(
      (s) =>
        s.currency === currency &&
        s.closedAt !== null &&
        s.transferredAt === null &&
        s.periodStart <= occurredAt &&
        occurredAt < s.closedAt &&
        (s.closedAt <= now || s.paidAt !== null),
    ) ?? null
  );
}
