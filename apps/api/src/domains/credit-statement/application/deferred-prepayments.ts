import { toMoney } from "@finance/money";

import type { BankAccountRepositoryPort } from "../../bank-account/domain/ports/bank-account.repository.port";
import type { TransactionWriterRepositoryPort } from "../../transaction/domain/ports/transaction-writer.repository.port";
import type { CreditStatementRepositoryPort } from "../domain/ports/credit-statement.repository.port";
import { PaymentExceedsRemainingError } from "../domain/errors";

/** What is abonado for a statement that doesn't exist yet is capped by everything the card owes
 * today, read on the account row LOCKED. */
export async function assertPoolCovers(
  accounts: Pick<BankAccountRepositoryPort, "lockLimitsWithTx">,
  tx: unknown,
  userId: string,
  accountId: string,
  amount: string,
): Promise<void> {
  const row = (await accounts.lockLimitsWithTx(tx, userId, [accountId])).get(accountId);
  if (row && toMoney(amount).greaterThan(toMoney(row.creditUsed))) {
    throw new PaymentExceedsRemainingError();
  }
}

/**
 * The prepayments made "for the next statement" stay on the OPEN period, without counting in it,
 * until it closes. Every path that closes a period (generating it, paying it while open) calls
 * this inside its own transaction, after the closed row was written or locked — a prepayment
 * takes that same lock, so none can slip in behind. `nextStatementId` is only called when there
 * is something to move.
 */
export async function releaseDeferredPrepaymentsWithTx(
  deps: {
    statements: Pick<CreditStatementRepositoryPort, "addPrepaidWithTx">;
    transactions: Pick<
      TransactionWriterRepositoryPort,
      "sumDeferredPrepaymentsWithTx" | "moveDeferredPrepaymentsWithTx"
    >;
  },
  tx: unknown,
  closedStatementId: string,
  nextStatementId: () => Promise<string>,
): Promise<void> {
  const total = await deps.transactions.sumDeferredPrepaymentsWithTx(tx, closedStatementId);
  if (!toMoney(total).greaterThan(0)) return;
  const nextId = await nextStatementId();
  await deps.transactions.moveDeferredPrepaymentsWithTx(tx, closedStatementId, nextId);
  await deps.statements.addPrepaidWithTx(tx, nextId, total);
}
