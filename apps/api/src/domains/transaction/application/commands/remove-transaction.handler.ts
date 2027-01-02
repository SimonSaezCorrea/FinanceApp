import { Inject, Injectable } from "@nestjs/common";
import { CommandHandler, EventBus } from "@nestjs/cqrs";

import { subtractMoney } from "@finance/money";

import { BaseCommandHandler, type HandleResult } from "../../../../infra/cqrs/base-command.handler";
import { PrismaService } from "../../../../infra/prisma/prisma.service";
import {
  TRANSACTION_FIELD_VALUE_REPOSITORY,
  type TransactionFieldValueRepositoryPort,
} from "../../../transaction-field-value/domain/ports/transaction-field-value.repository.port";
import {
  reverseBalanceDelta,
  reverseCashDelta,
  reverseTransferLegDelta,
} from "../../domain/balance-delta";
import {
  BANK_ACCOUNT_REPOSITORY,
  type BankAccountRepositoryPort,
} from "../../../bank-account/domain/ports/bank-account.repository.port";
import {
  CARD_ACCOUNT_REPOSITORY,
  type CardAccountRepositoryPort,
} from "../../../card-account/domain/ports/card-account.repository.port";
import {
  CARD_LIMIT_REPOSITORY,
  type CardLimitRepositoryPort,
} from "../../../card-limit/domain/ports/card-limit.repository.port";
import {
  CREDIT_STATEMENT_REPOSITORY,
  type CreditStatementRepositoryPort,
} from "../../../credit-statement/domain/ports/credit-statement.repository.port";
import { undoStatementPaymentWithTx } from "../../../credit-statement/application/statement-payment-undo";
import {
  INSTALLMENT_PLAN_REPOSITORY,
  type InstallmentPlanRepositoryPort,
} from "../../../installment-plan/domain/ports/installment-plan.repository.port";
import {
  INSTALLMENT_PAYMENT_LOOKUP,
  type InstallmentPaymentLookupPort,
} from "../../../installment-payment/domain/ports/installment-payment-lookup.port";
import {
  TransactionLinkedToInstallmentError,
  TransactionLinkedToStatementError,
  TransactionNotFoundError,
} from "../../domain/errors";
import { MovementPolicy } from "../../domain/movement-policy";
import type { Transaction } from "../../domain/transaction.aggregate";
import {
  TRANSACTION_REPOSITORY,
  type TransactionRepositoryPort,
} from "../../domain/ports/transaction.repository.port";
import {
  TRANSACTION_WRITER_REPOSITORY,
  type TransactionWriterRepositoryPort,
} from "../../domain/ports/transaction-writer.repository.port";
import { loadAccountContext } from "../account-context.loader";
import { reconcilePrepaymentWithTx } from "./reconcile-prepayment";
import { loadTransferAccounts } from "./create-transfer.handler";
import { netDeltas } from "./update-transfer.handler";
import {
  applyCorrectionsWithTx,
  assertAnswered,
  correctionEffects,
  planCorrectionsWithTx,
  poolShare,
  signedAmount,
  statementQuestions,
  type StatementChange,
} from "../../../credit-statement/application/statement-correction";
import { assertAccountEffectsLocked } from "../account-limits";
import { RemoveTransactionCommand } from "./remove-transaction.command";

interface Context {
  current: Transaction;
  creditUsedDelta: { accountId: string; delta: string } | null;
  /** What deleting this movement gives back to the account's cash balance
   * ("0" for one charged to a credit line, which never took cash out). */
  cashReversal: string;
  /** Spec 019: set only when this movement is a prepago — see
   * `update-transaction.handler.ts`'s own field of the same name. */
  prepaymentReversal: {
    accountId: string;
    statementId: string;
    oldAmount: string;
    deferred: boolean;
  } | null;
  /** A prepayment in another currency: its two legs, undone together. */
  settlementPair: { expense: Transaction; income: Transaction } | null;
  /** A statement's payment (its source EXPENSE, or the settlement INCOME of a period in another
   * currency): deleting either undoes the whole payment, like "Deshacer pago". */
  statementPayment: { accountId: string; statementId: string } | null;
  /** Spec 045: it belongs to a statement already settled, which has to follow. */
  correction: { scope: StatementScope; change: StatementChange } | null;
}

interface StatementScope {
  userId: string;
  accountId: string;
  accountCurrency: string;
}

/**
 * Deletes a movement, reverting its contribution to the credit pool it drew
 * on (if any) — unless its billing period is already PAID (settled, never
 * touched again). Ported unchanged from `TransactionsService.remove`.
 */
@Injectable()
@CommandHandler(RemoveTransactionCommand)
export class RemoveTransactionHandler extends BaseCommandHandler<
  RemoveTransactionCommand,
  void,
  Context
> {
  constructor(
    eventBus: EventBus,
    @Inject(TRANSACTION_REPOSITORY) private readonly repo: TransactionRepositoryPort,
    @Inject(BANK_ACCOUNT_REPOSITORY) private readonly accounts: BankAccountRepositoryPort,
    @Inject(CARD_ACCOUNT_REPOSITORY) private readonly cards: CardAccountRepositoryPort,
    @Inject(CARD_LIMIT_REPOSITORY) private readonly cardLimits: CardLimitRepositoryPort,
    @Inject(CREDIT_STATEMENT_REPOSITORY) private readonly statements: CreditStatementRepositoryPort,
    @Inject(INSTALLMENT_PAYMENT_LOOKUP)
    private readonly installmentPayments: InstallmentPaymentLookupPort,
    @Inject(TRANSACTION_WRITER_REPOSITORY)
    private readonly transactionWriter: TransactionWriterRepositoryPort,
    @Inject(INSTALLMENT_PLAN_REPOSITORY) private readonly plans: InstallmentPlanRepositoryPort,
    private readonly prisma: PrismaService,
    @Inject(TRANSACTION_FIELD_VALUE_REPOSITORY)
    private readonly fieldValues: TransactionFieldValueRepositoryPort,
  ) {
    super(eventBus);
  }

  protected async loadContext(command: RemoveTransactionCommand): Promise<Context> {
    const current = await this.repo.findOne(command.userId, command.id);
    if (!current) throw new TransactionNotFoundError();
    // Deleting it here would leave the instalment marked paid with nothing behind it.
    // Undoing the instalment from its plan deletes this row as part of the same
    // reversal (FR-028a). Spec 014, FR-024: a plan's PURCHASE movement carries
    // `installmentPlanId` directly on its own row — it is never linked via
    // `installmentPayment.transactionId` (that link is for a PAYMENT, not a
    // purchase), so the lookup alone would miss it.
    if (
      current.snapshot().installmentPlanId !== null ||
      (await this.installmentPayments.isLinkedToPayment(command.userId, command.id))
    ) {
      throw new TransactionLinkedToInstallmentError();
    }
    // Spec 028 US3: the account-currency charge of a transfer is undone from its statement
    // ("Deshacer traspaso"), never edited or deleted here.
    if ((await this.statements.transferInfoFor([command.id])).has(command.id)) {
      throw new TransactionLinkedToStatementError();
    }
    const none = {
      prepaymentReversal: null,
      settlementPair: null,
      statementPayment: null,
      correction: null,
    };
    // A statement's payment EXPENSE: deleting it undoes the payment (below), never just the row —
    // that left the statement paid with its money already back in the source account.
    const paid = (await this.statements.paymentInfoFor([command.id])).get(command.id);
    if (paid) {
      return { ...none, current, creditUsedDelta: null, cashReversal: "0", statementPayment: paid };
    }
    // Spec 030 (028 R10): a statement's settlement INCOME. A prepayment in another currency is
    // deleted as a pair; a payment's settlement undoes that payment; anything else is refused.
    if (current.snapshot().settlesStatementId !== null) {
      const pairId = current.snapshot().settlementPairId ?? null;
      const pair = pairId ? await this.repo.findSettlementPair(command.userId, pairId) : null;
      // In the account's own currency the prepayment is its source EXPENSE: deleting the card's
      // INCOME deletes that one, which takes this row along.
      if (pair?.expense.snapshot().prepaymentStatementId) {
        return this.loadContext(
          new RemoveTransactionCommand(command.userId, pair.expense.id, command.statementAnswers),
        );
      }
      if (pair) {
        return { ...none, current, creditUsedDelta: null, cashReversal: "0", settlementPair: pair };
      }
      const statementId = current.snapshot().settlesStatementId!;
      const accountId = current.bankAccountId;
      const statement = accountId
        ? await this.statements.findById(command.userId, accountId, statementId)
        : null;
      if (
        !statement ||
        statement.paidAt === null ||
        statement.settlementTransactionId !== command.id
      ) {
        throw new TransactionLinkedToStatementError();
      }
      return {
        ...none,
        current,
        creditUsedDelta: null,
        cashReversal: "0",
        statementPayment: { accountId: accountId!, statementId },
      };
    }

    // A transfer leg is deleted as a PAIR (FR-015): the user deletes from the row
    // they're looking at and has no reason to know there are two.
    if (current.isTransferLeg) {
      return {
        current,
        creditUsedDelta: null,
        // A transfer never involves a card and is settled below as a pair.
        cashReversal: reverseBalanceDelta(current.type, current.amount),
        ...none,
      };
    }

    const statement =
      current.creditStatementId && current.bankAccountId
        ? await this.statements.findById(
            command.userId,
            current.bankAccountId,
            current.creditStatementId,
          )
        : null;

    let creditUsedDelta: { accountId: string; delta: string } | null = null;
    // A movement linked to a statement was charged to a credit line, whatever
    // its state: it never took cash out, so deleting it gives none back.
    let cashReversal = current.creditStatementId ? "0" : null;
    let correction: Context["correction"] = null;
    if (current.bankAccountId) {
      const loaded = await loadAccountContext(this.accounts, command.userId, current.bankAccountId);
      const account = loaded?.context ?? null;
      const card = current.cardId
        ? await this.cards.findOnAccount(command.userId, current.bankAccountId, current.cardId)
        : null;
      const cardLimit =
        card?.kind === "CREDIT"
          ? await this.cardLimits.findForCardCurrency(
              command.userId,
              current.cardId!,
              current.currency,
            )
          : null;
      const contribution = account
        ? MovementPolicy.contribution(
            {
              type: current.type,
              amount: current.amount,
              currency: current.currency,
              financeCharge: current.snapshot().financeCharge,
            },
            account,
            card,
            cardLimit,
          )
        : "0";
      const inPool = poolShare(statement?.settlement ?? "UNPAID", contribution);
      if (inPool !== "0") {
        creditUsedDelta = {
          accountId: current.bankAccountId,
          delta: subtractMoney("0", inPool),
        };
      }
      if (statement && statement.settlement !== "UNPAID") {
        const scope = {
          userId: command.userId,
          accountId: current.bankAccountId,
          accountCurrency: account?.currency ?? statement.currency,
        };
        const change: StatementChange = {
          statement,
          kind: "CHANGE",
          delta: subtractMoney("0", signedAmount(current)),
        };
        assertAnswered(
          await statementQuestions(this.statements, scope, [change]),
          command.statementAnswers,
        );
        correction = { scope, change };
      }
      cashReversal ??= reverseCashDelta(current.type, current.amount, account, card);
    }

    // Spec 019: a prepago's own movement is fully deletable (FR-012) — never
    // read-only like an instalment payment. Deleting it must reconcile the
    // period it abonó in the SAME transaction as this delete.
    const snap = current.snapshot();
    const prepaymentReversal = snap.prepaymentStatementId
      ? {
          accountId: snap.prepaymentAccountId!,
          statementId: snap.prepaymentStatementId,
          oldAmount: current.amount,
          deferred: snap.prepaymentDeferred ?? false,
        }
      : null;

    return {
      current,
      creditUsedDelta,
      cashReversal: cashReversal ?? reverseBalanceDelta(current.type, current.amount),
      prepaymentReversal,
      settlementPair: null,
      statementPayment: null,
      correction,
    };
  }

  protected async handle(
    command: RemoveTransactionCommand,
    context: Context,
  ): Promise<HandleResult<void>> {
    const { current } = context;
    if (context.statementPayment) {
      await this.undoStatementPayment(command.userId, context.statementPayment);
      return { result: undefined, events: [] };
    }
    if (context.settlementPair) {
      await this.undoForeignPrepayment(command.userId, context.settlementPair);
      return { result: undefined, events: [] };
    }
    if (current.isTransferLeg) {
      const pair = await this.repo.findTransferGroup(command.userId, current.transferGroupId!);
      if (!pair) throw new TransactionNotFoundError();
      // A leg on a credit card account gives back pool, not cash.
      const legs = await loadTransferAccounts(
        this.accounts,
        command.userId,
        pair.outgoing.bankAccountId ?? undefined,
        pair.incoming.bankAccountId ?? undefined,
      );
      const deltas = netDeltas([
        ...(legs.from ? [reverseTransferLegDelta("EXPENSE", pair.outgoing.amount, legs.from)] : []),
        ...(legs.to ? [reverseTransferLegDelta("INCOME", pair.incoming.amount, legs.to)] : []),
      ]);
      const groupId = current.transferGroupId!;
      // Deleting one leg deletes the pair — and undoes what it covered (specs/036, FR-025).
      const removed = await this.prisma.$transaction(async (tx) => {
        const ok = await this.repo.removeTransferPairWithTx(tx, command.userId, groupId, deltas);
        if (ok) await this.fieldValues.revertCoverWithTx(tx, command.userId, [groupId]);
        return ok;
      });
      if (!removed) throw new TransactionNotFoundError();
      return { result: undefined, events: [] };
    }

    const balanceDeltas =
      context.current.bankAccountId && context.cashReversal !== "0"
        ? [{ accountId: context.current.bankAccountId, delta: context.cashReversal }]
        : [];

    const reversal = context.prepaymentReversal;
    if (reversal) {
      const ok = await this.prisma.$transaction(async (tx) => {
        const removed = await this.repo.removeWithTx(
          tx,
          command.userId,
          current.id,
          context.creditUsedDelta,
          balanceDeltas,
        );
        if (!removed) return false;
        await this.transactionWriter.deletePrepaymentIncomeWithTx(tx, command.userId, current.id);
        await reconcilePrepaymentWithTx(
          {
            statements: this.statements,
            accounts: this.accounts,
            transactions: this.transactionWriter,
          },
          tx,
          { userId: command.userId, ...reversal, newAmount: "0" },
        );
        return true;
      });
      if (!ok) throw new TransactionNotFoundError();
      return { result: undefined, events: [] };
    }

    if (context.correction) {
      const { scope, change } = context.correction;
      const deps = {
        statements: this.statements,
        accounts: this.accounts,
        transactions: this.transactionWriter,
      };
      const ok = await this.prisma.$transaction(async (tx) => {
        const corrections = await planCorrectionsWithTx(
          this.statements,
          tx,
          scope,
          [change],
          command.statementAnswers,
        );
        await assertAccountEffectsLocked(this.accounts, tx, command.userId, [
          { accountId: scope.accountId, pool: context.creditUsedDelta?.delta },
          ...correctionEffects(corrections),
        ]);
        const removed = await this.repo.removeWithTx(
          tx,
          command.userId,
          current.id,
          context.creditUsedDelta,
          balanceDeltas,
        );
        if (removed) await applyCorrectionsWithTx(deps, tx, scope, corrections);
        return removed;
      });
      if (!ok) throw new TransactionNotFoundError();
      return { result: undefined, events: [] };
    }

    const ok = await this.repo.removeWithCreditAdjustment(
      command.userId,
      command.id,
      context.creditUsedDelta,
      // Undo what this movement did to the balance — nothing, when it was
      // charged to a credit line (the cash never left; see `cashDelta`).
      balanceDeltas,
    );
    if (!ok) throw new TransactionNotFoundError();
    return { result: undefined, events: [] };
  }

  /** Deleting a statement's payment from Movimientos = "Deshacer pago": the same
   * `undoStatementPaymentWithTx` the statement's own button runs, so both undo the same things. */
  private async undoStatementPayment(
    userId: string,
    target: { accountId: string; statementId: string },
  ): Promise<void> {
    const account = await this.accounts.findById(userId, target.accountId);
    if (!account) throw new TransactionNotFoundError();
    await this.prisma.$transaction((tx) =>
      undoStatementPaymentWithTx(
        {
          statements: this.statements,
          accounts: this.accounts,
          transactions: this.transactionWriter,
          plans: this.plans,
        },
        tx,
        { userId, ...target, accountCurrency: account.snapshot().currency },
      ),
    );
  }

  /**
   * Undoes a prepayment in another currency (spec 030): both legs go, the pesos come back to the
   * source account, and the period's `prepaidAmount` drops by the dollars it had settled — the
   * exact mirror of `PrepayOpenPeriodHandler`, in one `$transaction`. Only while that period is
   * not settled yet (neither paid nor transferred): a settled period's figures are frozen, and is
   * corrected from the statement instead. The pool in the account's currency never moved, so it
   * doesn't move back either.
   */
  private async undoForeignPrepayment(
    userId: string,
    pair: { expense: Transaction; income: Transaction },
  ): Promise<void> {
    const { expense, income } = pair;
    const accountId = income.bankAccountId;
    const statementId = income.snapshot().settlesStatementId;
    if (!accountId || !statementId || !expense.bankAccountId) {
      throw new TransactionLinkedToStatementError();
    }
    await this.prisma.$transaction(async (tx) => {
      // Locked, like the prepayment itself: a concurrent prepay or pay serializes here.
      const statement = await this.statements.findByIdForUpdateWithTx(
        tx,
        userId,
        accountId,
        statementId,
      );
      if (!statement || statement.paidAt !== null || statement.transferredAt !== null) {
        throw new TransactionLinkedToStatementError();
      }
      const breakdown = await this.statements.breakdown(statement.id);
      const grossTotal = statement.grossTotalFor(breakdown.purchases, breakdown.installments);
      statement.changePrepayment(grossTotal, income.amount, "0");
      await this.statements.saveWithTx(tx, statement);

      const removedExpense = await this.repo.removeWithTx(tx, userId, expense.id, null, [
        {
          accountId: expense.bankAccountId!,
          delta: reverseBalanceDelta("EXPENSE", expense.amount),
        },
      ]);
      const removedIncome = await this.repo.removeWithTx(tx, userId, income.id, null, []);
      if (!removedExpense || !removedIncome) throw new TransactionNotFoundError();
    });
  }
}
