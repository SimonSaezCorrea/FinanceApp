import { accounts as accountsContract, type accounts } from "@finance/contracts";

import { localDay } from "../../exchange-rates/lib/day";

/** Accounts a card can pay itself from — the same rule the API applies. */
export function autoPaySources(
  card: accounts.BankAccount,
  all: readonly accounts.BankAccount[],
): accounts.BankAccount[] {
  return all.filter(
    (a) => a.status === "ACTIVE" && a.type !== "CREDIT_CARD" && a.currency === card.currency,
  );
}

/**
 * What turning the automatic payment on now would do with the statements already there: the next
 * one it pays, and those that are past due, which stay for the person to settle.
 */
export function autoPayPreview(
  card: accounts.BankAccount,
  statements: readonly accounts.CreditStatement[],
  now: Date = new Date(),
): { next: accounts.CreditStatement | null; overdue: accounts.CreditStatement[] } {
  const today = localDay(now);
  const due = statements
    .filter(
      (s) =>
        s.closedAt !== null &&
        s.dueDate !== null &&
        s.currency === card.currency &&
        !accountsContract.isSettled(s) &&
        Number(s.remainingAmount) > 0,
    )
    .sort((a, b) => new Date(a.dueDate!).getTime() - new Date(b.dueDate!).getTime());
  const isPast = (s: accounts.CreditStatement) => localDay(new Date(s.dueDate!)) < today;
  return { next: due.find((s) => !isPast(s)) ?? null, overdue: due.filter(isPast) };
}
