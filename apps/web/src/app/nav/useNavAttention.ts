import { useMemo, useState } from "react";

import { useAccounts } from "../../domains/accounts/hooks/useAccounts";
import { useDueStatements } from "../../domains/dashboard/hooks/useDueStatements";
import {
  type AttentionItem,
  attentionItems,
  upcomingPayments,
} from "../../domains/dashboard/lib/metrics";
import { useDebts } from "../../domains/debts/hooks/useDebts";
import { useInstallments } from "../../domains/installments/hooks/useInstallments";
import { useRecurring } from "../../domains/recurring/hooks/useRecurring";

/** The section where each kind of urgent thing gets resolved. */
const SECTION_OF: Record<AttentionItem["kind"], string> = {
  statement: "/accounts",
  overdrawn: "/accounts",
  installment: "/installments",
  debt: "/debts",
  recurring: "/recurring",
};

export interface NavAttention {
  /** Everything due soon or overdue, overdue first (the Panel's "Requiere atención", uncapped). */
  items: AttentionItem[];
  /** How many of them each section holds, keyed by its path. */
  countBySection: Record<string, number>;
}

/**
 * What the navigation flags: the same rule as the Panel's "Requiere atención", over the same
 * queries (one cache), so a badge in the sidebar and a card on the Panel never disagree.
 */
export function useNavAttention(): NavAttention {
  // The day the shell mounted: stable across renders, like the Panel's own `now`.
  const [now] = useState(() => new Date());
  const accountsQuery = useAccounts();
  const installmentsQuery = useInstallments();
  const debtsQuery = useDebts();
  const recurringQuery = useRecurring();
  const accountList = useMemo(() => accountsQuery.data ?? [], [accountsQuery.data]);
  const due = useDueStatements(accountList);

  const items = useMemo(() => {
    const upcoming = upcomingPayments(
      installmentsQuery.data ?? [],
      debtsQuery.data ?? [],
      recurringQuery.data ?? [],
      now,
      50,
    );
    return attentionItems(due.items, upcoming, now, { limit: 50 });
  }, [due.items, installmentsQuery.data, debtsQuery.data, recurringQuery.data, now]);

  const countBySection = useMemo(() => {
    const out: Record<string, number> = {};
    for (const item of items) {
      const section = SECTION_OF[item.kind];
      out[section] = (out[section] ?? 0) + 1;
    }
    return out;
  }, [items]);

  return { items, countBySection };
}
