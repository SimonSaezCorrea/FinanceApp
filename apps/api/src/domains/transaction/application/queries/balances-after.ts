import type { transactions } from "@finance/contracts";
import { subtractMoney } from "@finance/money";

import type { CashBalanceLookupPort } from "../../../bank-account/domain/ports/cash-balance-lookup.port";
import type { CardAccountRepositoryPort } from "../../../card-account/domain/ports/card-account.repository.port";
import type { LaterCashLookupPort } from "../../domain/ports/later-cash-lookup.port";

export interface BalancesAfterDeps {
  balances: CashBalanceLookupPort;
  cards: Pick<CardAccountRepositoryPort, "kindsForUser">;
  laterCash: LaterCashLookupPort;
}

/**
 * By movement id, its account's cash balance right after it: today's balance with every newer
 * movement undone, so the newest one always reads exactly what the account shows. Absent for a
 * movement with no account or on a credit card account, which holds no cash.
 */
export async function balancesAfter(
  deps: BalancesAfterDeps,
  userId: string,
  items: readonly Pick<transactions.Transaction, "id" | "bankAccountId" | "occurredAt">[],
): Promise<Map<string, string>> {
  const accountIds = [...new Set(items.flatMap((i) => i.bankAccountId ?? []))];
  if (accountIds.length === 0) return new Map();
  const balances = await deps.balances.cashBalances(userId, accountIds);
  const inCash = items.filter((i) => i.bankAccountId && balances.has(i.bankAccountId));
  if (inCash.length === 0) return new Map();

  const kinds = await deps.cards.kindsForUser(userId);
  const later = await deps.laterCash.cashMovedAfter(userId, {
    transactionIds: inCash.map((i) => i.id),
    accountIds: [...balances.keys()],
    creditCardIds: [...kinds].filter(([, kind]) => kind === "CREDIT").map(([id]) => id),
    since: new Date(Math.min(...inCash.map((i) => Date.parse(i.occurredAt)))),
  });
  const result = new Map<string, string>();
  for (const item of inCash) {
    const moved = later.get(item.id);
    if (moved === undefined) continue;
    result.set(item.id, subtractMoney(balances.get(item.bankAccountId!)!, moved));
  }
  return result;
}
