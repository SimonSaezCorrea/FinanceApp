import type { accounts } from "@finance/contracts";

import { chileDay } from "../../exchange-rate/domain/exchange-rate.entity";

/** The card pays itself: from which account (null = it was deleted) and since when. */
export interface AutoPayConfig {
  fromAccountId: string | null;
  since: Date;
}

export type AutoPayMode = "INCLUDED" | "EXCLUDED" | null;

interface StatementFacts {
  closedAt: Date | null;
  paidAt: Date | null;
  transferredAt: Date | null;
  dueDate: Date | null;
  currency: string;
  autoPayMode: AutoPayMode;
}

/**
 * What the automatic payment does with one statement; null when there is nothing to say (the card
 * doesn't pay itself, or the statement is open, settled or has no due date).
 *
 * Days are Chile's calendar days: `dueDate` is stored as the END of its day, so comparing instants
 * would call a statement due one day late.
 */
export function autoPayStatus(
  statement: StatementFacts,
  config: AutoPayConfig | null,
  accountCurrency: string,
): accounts.StatementAutoPayStatus | null {
  if (!config || !statement.closedAt || !statement.dueDate) return null;
  if (statement.paidAt || statement.transferredAt) return null;
  if (statement.currency !== accountCurrency) return "OTHER_CURRENCY";
  if (statement.autoPayMode === "EXCLUDED") return "EXCLUDED";
  // Put back by the person: it pays itself even if it was due before turning this on.
  if (
    statement.autoPayMode !== "INCLUDED" &&
    chileDay(statement.dueDate) < chileDay(config.since)
  ) {
    return "NOT_COVERED";
  }
  return config.fromAccountId ? "SCHEDULED" : "NO_SOURCE";
}

/** Its due day is here or already passed. */
export function isDueDay(dueDate: Date, now: Date): boolean {
  return chileDay(dueDate) <= chileDay(now);
}

/** When the payment is dated: midday UTC of the due day, the same calendar day in Chile all year
 * and already past when the job runs — however late it runs. */
export function autoPaymentDate(dueDate: Date): Date {
  return new Date(`${chileDay(dueDate)}T12:00:00.000Z`);
}
