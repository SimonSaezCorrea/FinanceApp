import type { AccountType } from "../common/account-type";

/**
 * The `n`-th occurrence (0 = the anchor) of a series. Always counted from the anchor, never from
 * the previous occurrence, and clamped to the month's last day: a series of the 31st charges on
 * Feb 28 and is back on the 31st in March. Stepping with `setUTCMonth` turned Jan 31 into Mar 3
 * and stayed on the 3rd for good.
 */
export function occurrenceAt(
  anchor: Date,
  frequency: "WEEKLY" | "MONTHLY" | "YEARLY",
  interval: number,
  n: number,
): Date {
  const steps = Math.max(1, interval) * n;
  const d = new Date(anchor.getTime());
  if (frequency === "WEEKLY") {
    d.setUTCDate(d.getUTCDate() + 7 * steps);
    return d;
  }
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + (frequency === "MONTHLY" ? steps : 12 * steps));
  const lastDay = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, lastDay));
  return d;
}

/**
 * Why a series can't record its own movements on `account`, or null when it can. One rule for the
 * form's switch and the API: an account is needed; a credit card account needs the card (every
 * purchase there is made with one); any other account holds a single currency, and nothing here
 * converts.
 */
export function autoRecordProblem(
  series: { currency: string; cardId?: string | null },
  account: { type: AccountType; currency: string } | null | undefined,
): "RECURRING_AUTO_ACCOUNT_REQUIRED" | "CARD_REQUIRED" | "RECURRING_AUTO_CURRENCY_MISMATCH" | null {
  if (!account) return "RECURRING_AUTO_ACCOUNT_REQUIRED";
  if (account.type === "CREDIT_CARD") return series.cardId ? null : "CARD_REQUIRED";
  return account.currency === series.currency ? null : "RECURRING_AUTO_CURRENCY_MISMATCH";
}
