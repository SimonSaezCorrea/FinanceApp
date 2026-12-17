import Decimal from "decimal.js";

import type { debts } from "@finance/contracts";

import { isOpen, isOverdue, leftAmount } from "./debtMetrics";

/** Several open debts with the same person, in the same direction and currency. */
export interface DebtGroup {
  /** Stable across renders: person (case and accents ignored) + direction + currency. */
  readonly key: string;
  readonly counterparty: string;
  readonly direction: debts.Debt["direction"];
  readonly currency: string;
  readonly debts: debts.Debt[];
  /** Sum of what is still owed across the group. */
  readonly total: string;
  /** The earliest due date among its debts (an overdue one wins), null when none has one. */
  readonly nextDueAt: string | null;
  readonly overdue: boolean;
}

export type DebtListItem =
  | { readonly kind: "debt"; readonly debt: debts.Debt }
  | { readonly kind: "group"; readonly group: DebtGroup };

function personKey(debt: debts.Debt): string {
  const name = debt.counterparty
    .trim()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
  return `${name}|${debt.direction}|${debt.currency}`;
}

/**
 * Folds the open debts a person has in common into ONE group, so someone you lent to
 * three times reads as one line with a total instead of three. The same person in the
 * other direction (or another currency) stays apart: those figures don't net against
 * each other, and mixing them would describe nothing real.
 *
 * Only OPEN debts group. A settled or closed-unpaid one is history with its own date,
 * so it always keeps its own row. A group sits where its first member sat, which keeps
 * the caller's order (by due date) and so puts the most urgent member in charge.
 * A person with a single open debt is not a group.
 */
export function groupDebts(list: debts.Debt[], now: Date = new Date()): DebtListItem[] {
  const members = new Map<string, debts.Debt[]>();
  for (const debt of list) {
    if (!isOpen(debt)) continue;
    const key = personKey(debt);
    members.set(key, [...(members.get(key) ?? []), debt]);
  }

  const items: DebtListItem[] = [];
  const placed = new Set<string>();
  for (const debt of list) {
    const key = personKey(debt);
    const together = isOpen(debt) ? members.get(key) : undefined;
    if (!together || together.length < 2) {
      items.push({ kind: "debt", debt });
      continue;
    }
    if (placed.has(key)) continue;
    placed.add(key);

    const dated = together.filter((d) => d.dueAt !== null);
    const nextDueAt =
      dated.length === 0
        ? null
        : dated.reduce((a, b) => (new Date(a.dueAt!) <= new Date(b.dueAt!) ? a : b)).dueAt;
    items.push({
      kind: "group",
      group: {
        key,
        counterparty: debt.counterparty,
        direction: debt.direction,
        currency: debt.currency,
        debts: together,
        total: together.reduce((acc, d) => acc.plus(leftAmount(d)), new Decimal(0)).toFixed(4),
        nextDueAt,
        overdue: together.some((d) => isOverdue(d, now)),
      },
    });
  }
  return items;
}
