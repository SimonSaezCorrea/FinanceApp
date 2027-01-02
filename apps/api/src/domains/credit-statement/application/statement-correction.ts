import type { transactions } from "@finance/contracts";
import { addMoney, subtractMoney, toMoney } from "@finance/money";

import type { BankAccountRepositoryPort } from "../../bank-account/domain/ports/bank-account.repository.port";
import type { AccountEffect } from "../../transaction/application/account-limits";
import type { TransactionWriterRepositoryPort } from "../../transaction/domain/ports/transaction-writer.repository.port";
import type { CreditStatement, StatementSettlement } from "../domain/credit-statement.aggregate";
import {
  PaymentCarryOverSettledError,
  StatementAnswerRequiredError,
  StatementChangedError,
  StatementNotFoundError,
} from "../domain/errors";
import type { CreditStatementRepositoryPort } from "../domain/ports/credit-statement.repository.port";

/** What a write does to the total of one closed statement (signed: an expense adds). */
export interface StatementChange {
  statement: CreditStatement;
  kind: transactions.StatementQuestion["kind"];
  delta: string;
}

interface Scope {
  userId: string;
  accountId: string;
  accountCurrency: string;
}

export function signedAmount(m: { type: "INCOME" | "EXPENSE"; amount: string }): string {
  return m.type === "EXPENSE" ? m.amount : subtractMoney("0", m.amount);
}

/** What the movement adds to the account's pool: nothing when the statement was paid in full — the
 * same amount it adds is what its payment now frees (spec 045, R7). */
export function poolShare(settlement: StatementSettlement, contribution: string): string {
  return settlement === "FULL" ? "0" : contribution;
}

async function totalAfter(
  statements: Pick<CreditStatementRepositoryPort, "breakdown">,
  statement: CreditStatement,
  delta: string,
  tx?: unknown,
): Promise<string> {
  const { purchases, installments } = await statements.breakdown(statement.id, tx);
  return statement.totalFor(addMoney(purchases, delta), installments);
}

/** The questions for these changes, each with exactly what answering yes would leave. */
export async function statementQuestions(
  statements: Pick<CreditStatementRepositoryPort, "breakdown" | "findById">,
  scope: Scope,
  changes: readonly StatementChange[],
): Promise<transactions.StatementQuestion[]> {
  return Promise.all(
    changes.map(async ({ statement, kind, delta }) => {
      const newTotal = await totalAfter(statements, statement, delta);
      const successor = statement.carriedToId
        ? await statements.findById(scope.userId, scope.accountId, statement.carriedToId)
        : null;
      const blocked =
        statement.correctionBlockedBy(newTotal) ??
        (successor && isSettled(successor) ? new PaymentCarryOverSettledError() : null);
      return {
        statementId: statement.id,
        accountId: scope.accountId,
        periodStart: statement.periodStart.toISOString(),
        closedAt: statement.closedAt!.toISOString(),
        currency: statement.currency,
        kind,
        settled: statement.settlement,
        foreign: statement.currency !== scope.accountCurrency,
        currentTotal: statement.paidAt
          ? statement.amount
          : await totalAfter(statements, statement, "0"),
        newTotal,
        blocked: blocked?.code ?? null,
      };
    }),
  );
}

/**
 * Throws the questions unless every one has its answer. A CHANGE answered "no" is asked again: the
 * movement is already in that statement, so without correcting the payment nothing can change.
 */
export function assertAnswered(
  questions: transactions.StatementQuestion[],
  answers: transactions.StatementAnswers | undefined,
): void {
  const pending = questions.some((q) => {
    const answer = answers?.find((a) => a.statementId === q.statementId);
    return !answer || (q.kind === "CHANGE" && !answer.include);
  });
  if (pending) throw new StatementAnswerRequiredError(questions);
}

export interface PlannedCorrection {
  statement: CreditStatement;
  paidDelta: string;
  carryOverDelta: string;
  /** Whose balance the payment came out of, when this correction moves it. */
  sourceAccountId: string | null;
}

/**
 * First half, before anything is written: locks each statement (then the one that received its
 * shortfall) and works out what correcting it moves. Refused if it is no longer what the person was
 * shown — another request paid, undid or corrected it, or this same one already ran — which is what
 * makes retrying an edit or a deletion safe (Constitution Principle VII).
 */
export async function planCorrectionsWithTx(
  statements: CreditStatementRepositoryPort,
  tx: unknown,
  scope: Scope,
  changes: readonly StatementChange[],
  answers: transactions.StatementAnswers,
): Promise<PlannedCorrection[]> {
  const planned: PlannedCorrection[] = [];
  const ordered = [...changes].sort((a, b) => a.statement.id.localeCompare(b.statement.id));
  for (const change of ordered) {
    const statement = await statements.findByIdForUpdateWithTx(
      tx,
      scope.userId,
      scope.accountId,
      change.statement.id,
    );
    if (!statement) throw new StatementNotFoundError();
    if (statement.settlement !== change.statement.settlement) throw new StatementChangedError();
    const total = await totalAfter(statements, statement, change.delta, tx);
    const expected = answers.find((a) => a.statementId === statement.id)?.expectedTotal;
    // An unpaid one keeps a live total and moves no payment: there is nothing to disagree about.
    if (
      statement.settlement !== "UNPAID" &&
      (expected === undefined || !toMoney(expected).equals(toMoney(total)))
    ) {
      throw new StatementChangedError();
    }
    const { paidDelta, carryOverDelta } = statement.correctTotal(total);
    if (statement.carriedToId && !toMoney(carryOverDelta).isZero()) {
      const successor = await statements.findByIdForUpdateWithTx(
        tx,
        scope.userId,
        scope.accountId,
        statement.carriedToId,
      );
      if (successor && isSettled(successor)) throw new PaymentCarryOverSettledError();
    }
    const movesSource =
      statement.settlement === "FULL" &&
      statement.currency === scope.accountCurrency &&
      // A payment whose movement is gone already gave its money back.
      statement.paidTransactionId !== null;
    planned.push({
      statement,
      paidDelta,
      carryOverDelta,
      sourceAccountId: movesSource ? statement.paidFromAccountId : null,
    });
  }
  return planned;
}

/** What the corrections take from (or give back to) the source accounts, to check with the rest of
 * the write's effects (`assertAccountEffectsLocked`). */
export function correctionEffects(planned: readonly PlannedCorrection[]): AccountEffect[] {
  return planned.map((p) => ({
    accountId: p.sourceAccountId,
    cash: subtractMoney("0", p.paidDelta),
  }));
}

/** Second half, in the same transaction as the movement: the statement, both movements of its
 * payment, the source's balance and what was carried to the next statement. */
export async function applyCorrectionsWithTx(
  deps: {
    statements: CreditStatementRepositoryPort;
    accounts: Pick<BankAccountRepositoryPort, "incrementBalanceWithTx">;
    transactions: Pick<TransactionWriterRepositoryPort, "updateAmountWithTx">;
  },
  tx: unknown,
  scope: Scope,
  planned: readonly PlannedCorrection[],
): Promise<void> {
  for (const { statement, paidDelta, carryOverDelta, sourceAccountId } of planned) {
    if (statement.settlement === "UNPAID") continue;
    if (!toMoney(paidDelta).isZero()) {
      const own = statement.currency === scope.accountCurrency;
      // In another currency what left the source (its pesos) is a fact the app can't recompute;
      // only the settlement, in the statement's own currency, follows.
      const movements = [
        own ? statement.paidTransactionId : null,
        statement.settlementTransactionId,
      ];
      for (const id of movements) {
        if (id) {
          await deps.transactions.updateAmountWithTx(tx, scope.userId, id, statement.paidAmount);
        }
      }
      if (sourceAccountId) {
        await deps.accounts.incrementBalanceWithTx(
          tx,
          scope.userId,
          sourceAccountId,
          subtractMoney("0", paidDelta),
        );
      }
    }
    if (statement.carriedToId && !toMoney(carryOverDelta).isZero()) {
      await deps.statements.addCarriedOverWithTx(tx, statement.carriedToId, carryOverDelta);
    }
    await deps.statements.saveWithTx(tx, statement);
  }
}

function isSettled(statement: CreditStatement): boolean {
  return statement.paidAt !== null || statement.transferredAt !== null;
}
