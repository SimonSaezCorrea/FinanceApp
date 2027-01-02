import { accounts as accountsContract, type accounts } from "@finance/contracts";

import { daysAfter, daysBefore, localDay } from "../../exchange-rates/lib/day";

/** Accounts a card can pay itself from — the same rule the API applies. */
export function autoPaySources(
  card: accounts.BankAccount,
  all: readonly accounts.BankAccount[],
): accounts.BankAccount[] {
  return all.filter(
    (a) => a.status === "ACTIVE" && a.type !== "CREDIT_CARD" && a.currency === card.currency,
  );
}

/** The local days a movement can carry to fall inside a closed statement: the API compares
 * instants, and a movement is dated at the START of its day. */
export function statementDays(s: { periodStart: string; closedAt: string }): {
  from: string;
  to: string;
} {
  const startsBefore = (day: string, instant: Date) => new Date(`${day}T00:00:00`) < instant;
  const start = new Date(s.periodStart);
  const close = new Date(s.closedAt);
  const first = localDay(start);
  const last = localDay(close);
  return {
    from: startsBefore(first, start) ? daysAfter(first, 1) : first,
    to: startsBefore(last, close) ? last : daysBefore(last, 1),
  };
}

/**
 * What turning the automatic payment on now would do with the statements already there: the next
 * one it pays, and those that are past due, which stay for the person to settle. One the person
 * left out (or whose payment they undid) is never promised.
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
  return {
    next: due.find((s) => !isPast(s) && s.autoPayMode !== "EXCLUDED") ?? null,
    overdue: due.filter((s) => isPast(s) && s.autoPayMode !== "INCLUDED"),
  };
}
