import { Inject, Injectable } from "@nestjs/common";
import { CommandHandler, EventBus } from "@nestjs/cqrs";

import type { accounts, transactions } from "@finance/contracts";
import { addMoney, subtractMoney, toMoney } from "@finance/money";

import {
  CATEGORY_LOOKUP,
  type CategoryLookupPort,
} from "../../../category/domain/ports/category-lookup.port";
import { assertSelectableCategory } from "../../../category/domain/category-policy";
import { RecurringExpenseNotFoundError } from "../../../recurring-expense/domain/errors";
import {
  RECURRING_EXPENSE_REPOSITORY,
  type RecurringExpenseRepositoryPort,
} from "../../../recurring-expense/domain/ports/recurring-expense.repository.port";
import { BaseCommandHandler, type HandleResult } from "../../../../infra/cqrs/base-command.handler";
import { PrismaService } from "../../../../infra/prisma/prisma.service";
import { cashDelta, reverseCashDelta } from "../../domain/balance-delta";
import { assertAccountEffectsLocked } from "../account-limits";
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
  ACCOUNT_CREDIT_LIMIT_REPOSITORY,
  type AccountCreditLimitRepositoryPort,
} from "../../../account-credit-limit/domain/ports/account-credit-limit.repository.port";
import {
  CREDIT_STATEMENT_REPOSITORY,
  type CreditStatementRepositoryPort,
} from "../../../credit-statement/domain/ports/credit-statement.repository.port";
import {
  INSTALLMENT_PAYMENT_LOOKUP,
  type InstallmentPaymentLookupPort,
} from "../../../installment-payment/domain/ports/installment-payment-lookup.port";
import {
  AccountNotFoundError,
  CardInactiveError,
  TransactionLinkedToInstallmentError,
  TransactionLinkedToStatementError,
  TransactionNotFoundError,
  TransferEditAsPairError,
} from "../../domain/errors";
import {
  MovementPolicy,
  type AccountContext,
  type EffectiveMovement,
} from "../../domain/movement-policy";
import type { Transaction, TransactionPatch } from "../../domain/transaction.aggregate";
import {
  TRANSACTION_REPOSITORY,
  type TransactionRepositoryPort,
} from "../../domain/ports/transaction.repository.port";
import {
  TRANSACTION_WRITER_REPOSITORY,
  type TransactionWriterRepositoryPort,
} from "../../domain/ports/transaction-writer.repository.port";
import { loadAccountContext } from "../account-context.loader";
import { cardLimitUsage } from "../card-limit-usage";
import type { CreditStatement } from "../../../credit-statement/domain/credit-statement.aggregate";
import { closedStatementFor } from "../../../credit-statement/domain/statement-membership";
import {
  applyCorrectionsWithTx,
  assertAnswered,
  correctionEffects,
  planCorrectionsWithTx,
  poolShare,
  signedAmount,
  statementQuestions,
  type PlannedCorrection,
  type StatementChange,
} from "../../../credit-statement/application/statement-correction";
import { foreignCreditContext, releaseForeign } from "../credit-pool-usage";
import { billingCurrencyOf } from "./create-transaction.handler";
import { reconcilePrepaymentWithTx } from "./reconcile-prepayment";
import { UpdateTransactionCommand } from "./update-transaction.command";

interface Context {
  current: Transaction;
  patch: TransactionPatch;
  creditUsedDeltas: { accountId: string; delta: string }[];
  balanceDeltas: { accountId: string; delta: string }[];
  /** Spec 019: set only when this movement is a prepago (`prepaymentStatementId`
   * on the row) — its old/new amount, so the CreditStatement it abonó can be
   * reconciled in the SAME transaction as the movement's own save. */
  prepaymentReversal: {
    accountId: string;
    statementId: string;
    oldAmount: string;
    newAmount: string;
    deferred: boolean;
  } | null;
  /** Re-runs the rules that read sums of other movements, inside the transaction (run-3). */
  recheckUsage: (() => Promise<unknown>) | null;
  /** Spec 045: settled statements it leaves, changes in or joins, by account — each has to follow. */
  corrections: { scope: StatementScope; changes: StatementChange[] }[];
}

interface StatementScope {
  userId: string;
  accountId: string;
  accountCurrency: string;
}

/**
 * Edits a movement: re-validates the *effective* (patched) movement, nets its
 * old vs. new contribution to the credit pool(s) involved (same account nets
 * to one delta, a cross-account move reverts the old one and applies the new
 * one independently), and re-links the billing period when its date, account or
 * currency changed. Spec 045: a statement already settled follows the edit — total,
 * payment, source balance — once the person confirms the bank's payment did too.
 */
@Injectable()
@CommandHandler(UpdateTransactionCommand)
export class UpdateTransactionHandler extends BaseCommandHandler<
  UpdateTransactionCommand,
  transactions.Transaction,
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
    private readonly prisma: PrismaService,
    @Inject(CATEGORY_LOOKUP) private readonly categories: CategoryLookupPort,
    @Inject(RECURRING_EXPENSE_REPOSITORY)
    private readonly recurring: RecurringExpenseRepositoryPort,
    @Inject(ACCOUNT_CREDIT_LIMIT_REPOSITORY)
    private readonly creditLines: AccountCreditLimitRepositoryPort,
  ) {
    super(eventBus);
  }

  protected async loadContext(command: UpdateTransactionCommand): Promise<Context> {
    const { input, userId, id } = command;
    const current = await this.repo.findOne(userId, id);
    if (!current) throw new TransactionNotFoundError();
    // Editing one leg alone would desynchronise the pair (and the two balances
    // behind it): a transfer is edited through its own endpoint.
    if (current.isTransferLeg) throw new TransferEditAsPairError();
    // This row's amount IS an instalment's payment: it is corrected by undoing and
    // re-paying that instalment, never edited here (FR-028a). Spec 014, FR-024: a
    // plan's PURCHASE movement carries `installmentPlanId` directly on its own row
    // — never linked via `installmentPayment.transactionId` (that link is for a
    // PAYMENT, not a purchase), so the lookup alone would miss it.
    if (
      current.snapshot().installmentPlanId !== null ||
      (await this.installmentPayments.isLinkedToPayment(userId, id))
    ) {
      throw new TransactionLinkedToInstallmentError();
    }
    // Spec 030 (028 R10): the movements that settle a statement in another currency are
    // corrected from that statement (correct its payment), never edited in place — doing
    // it here would leave the statement, the source balance and the limit disagreeing.
    if (current.snapshot().settlesStatementId !== null) {
      throw new TransactionLinkedToStatementError();
    }
    // Spec 028 US3: the account-currency charge of a transfer belongs to its statement too.
    if ((await this.statements.transferInfoFor([id])).has(id)) {
      throw new TransactionLinkedToStatementError();
    }
    // A statement's payment: editing it here would move the source balance while the statement
    // kept its paid figure. It is corrected with "Modificar pago" or undone (deleting it).
    if ((await this.statements.paymentInfoFor([id])).has(id)) {
      throw new TransactionLinkedToStatementError();
    }

    const effectiveType = input.type ?? current.type;
    // Only a CHANGED category is validated: re-sending the one the movement already
    // has must pass even when it's a system one the server assigned (e.g. "Deudas").
    if (
      input.recurringExpenseId &&
      input.recurringExpenseId !== current.snapshot().recurringExpenseId &&
      !(await this.recurring.findOne(command.userId, input.recurringExpenseId))
    ) {
      throw new RecurringExpenseNotFoundError();
    }
    if (input.categoryId !== undefined && input.categoryId !== current.snapshot().categoryId) {
      await assertSelectableCategory(
        this.categories,
        command.userId,
        input.categoryId,
        effectiveType,
      );
    }
    const effective: EffectiveMovement = {
      type: effectiveType,
      bankAccountId: input.bankAccountId ?? current.bankAccountId ?? "",
      cardId: effectiveType === "INCOME" ? undefined : (input.cardId ?? current.cardId),
      financeCharge: effectiveType === "EXPENSE" && current.snapshot().financeCharge,
      amount: input.amount ?? current.amount,
      currency: input.currency ?? current.currency,
    };

    const oldAccountId = current.bankAccountId;
    const oldLoaded = oldAccountId
      ? await loadAccountContext(this.accounts, userId, oldAccountId)
      : null;
    const oldAccount = oldLoaded?.context ?? null;
    let accountCreatedAt = oldLoaded?.createdAt ?? new Date();
    const oldCard =
      oldAccountId && current.cardId
        ? await this.cards.findOnAccount(userId, oldAccountId, current.cardId)
        : null;
    const oldCardLimit =
      oldCard?.kind === "CREDIT"
        ? await this.cardLimits.findForCardCurrency(userId, current.cardId!, current.currency)
        : null;
    const oldContribution =
      oldAccount != null
        ? MovementPolicy.contribution(
            {
              type: current.type,
              amount: current.amount,
              currency: current.currency,
              financeCharge: current.snapshot().financeCharge,
            },
            oldAccount,
            oldCard,
            oldCardLimit,
          )
        : "0";

    const snapshot = current.snapshot();
    const oldStatement =
      current.creditStatementId && oldAccountId
        ? await this.statements.findById(userId, oldAccountId, current.creditStatementId)
        : null;
    const oldSettlement = oldStatement?.settlement ?? "UNPAID";
    const occurredAt = input.occurredAt ? new Date(input.occurredAt) : snapshot.occurredAt;

    let newContribution = "0";
    /** The period it contributes to, by currency (null = none). */
    let statementCurrency: string | null = null;
    /** It stays in the period it is in: its date, account and currency didn't change. */
    let stays = false;
    /** Spec 045: the closed statement its new date falls in. */
    let closed: CreditStatement | null = null;
    let joins = false;
    let recheckUsage: (() => Promise<unknown>) | null = null;
    // Hoisted out of the block below: the cash delta needs to know what the
    // movement is charged to on BOTH sides of the edit, not just its pool.
    let newAccount: AccountContext | null = null;
    let newCard: { kind: accounts.CardKind } | null = null;
    const sameAccount = effective.bankAccountId === oldAccountId;
    if (effective.bankAccountId) {
      let account = sameAccount ? oldAccount : null;
      if (!account) {
        const newLoaded = await loadAccountContext(this.accounts, userId, effective.bankAccountId);
        account = newLoaded?.context ?? null;
        // The movement moved to a different account: its billing period must be
        // opened against THAT account's creation date, not the previous one's.
        if (newLoaded) accountCreatedAt = newLoaded.createdAt;
      }
      if (!account) throw new AccountNotFoundError();
      newAccount = account;
      const card = effective.cardId
        ? await this.cards.findOnAccount(userId, effective.bankAccountId, effective.cardId)
        : null;
      // Keeping the card it already had is fine; moving it onto a deactivated one isn't.
      if (card && !card.isActive && card.id !== current.cardId) throw new CardInactiveError();
      newCard = card;
      const cardLimit =
        card?.kind === "CREDIT"
          ? await this.cardLimits.findForCardCurrency(userId, effective.cardId!, effective.currency)
          : null;
      const checkedAccount = account;
      stays =
        (current.creditStatementId !== null || oldContribution !== "0") &&
        sameAccount &&
        effective.currency === current.currency &&
        occurredAt.getTime() === snapshot.occurredAt.getTime();
      if (!stays && account.type === "CREDIT_CARD") {
        const statements = await this.statements.listForAccount(userId, effective.bankAccountId);
        const now = new Date();
        closed = closedStatementFor(statements, effective.currency, occurredAt, now);
        const before = closedStatementFor(statements, effective.currency, snapshot.occurredAt, now);
        // Moved within the dates of the statement it is in, or of the one the person already said
        // it doesn't belong to: nothing to ask again.
        if (
          sameAccount &&
          effective.currency === current.currency &&
          closed !== null &&
          (closed.id === current.creditStatementId ||
            (snapshot.statementPinned === true && closed.id === before?.id))
        ) {
          stays = true;
          closed = null;
        }
      }
      joins =
        closed !== null &&
        input.statementAnswers?.find((a) => a.statementId === closed!.id)?.include !== false;
      const newSettlement = stays ? oldSettlement : joins ? closed!.settlement : "UNPAID";
      // Already paid with its statement: what it adds to each usage, its payment takes off.
      const paidOff =
        newSettlement === "FULL" && effective.type === "EXPENSE" ? effective.amount : "0";
      const runValidate = async () => {
        const cardUsage =
          cardLimit && card
            ? await cardLimitUsage(
                { movements: this.repo },
                {
                  userId,
                  accountId: effective.bankAccountId,
                  accountCurrency: account.currency ?? effective.currency,
                  card,
                  currency: effective.currency,
                  excludeTxId: id,
                },
              )
            : { income: "0", expense: "0" };
        const foreign = await foreignCreditContext(
          { lines: this.creditLines, movements: this.repo, statements: this.statements },
          account,
          {
            userId,
            accountId: effective.bankAccountId,
            currency: effective.currency,
            excludeTxId: id,
          },
        );
        const contribution = MovementPolicy.validate(
          effective,
          checkedAccount,
          card,
          cardLimit,
          { ...cardUsage, income: addMoney(cardUsage.income, paidOff) },
          addMoney(sameAccount ? poolShare(oldSettlement, oldContribution) : "0", paidOff),
          // Re-saving a movement already charged to THIS account must check against
          // the balance as it was BEFORE that charge, or editing it at all would look
          // like it doesn't fit. Only matters for a prepaid account, the one type the
          // policy bounds.
          sameAccount && current.type === "EXPENSE" ? current.amount : "0",
          releaseForeign(foreign, paidOff),
        );
        return { contribution, foreign };
      };
      const validated = await runValidate();
      newContribution = validated.contribution;
      statementCurrency = billingCurrencyOf(
        effective.currency,
        account,
        validated.foreign,
        newContribution,
      );
      // Sums of other movements (a card's own limit, credit in another currency) are read again
      // inside the transaction, after the accounts are locked (security run-3).
      if (cardLimit || effective.currency !== account.currency) recheckUsage = runValidate;
    }

    const patch: TransactionPatch = {};
    if (input.type !== undefined) patch.type = input.type;
    if (input.amount !== undefined) patch.amount = input.amount;
    if (input.currency !== undefined) patch.currency = input.currency;
    if (input.occurredAt !== undefined) patch.occurredAt = new Date(input.occurredAt);
    if (input.categoryId !== undefined) patch.categoryId = input.categoryId;
    if (input.recurringExpenseId !== undefined) patch.recurringExpenseId = input.recurringExpenseId;
    if (input.description !== undefined) patch.description = input.description;
    if (input.observation !== undefined) patch.observation = input.observation;
    if (input.emisor !== undefined) patch.emisor = input.emisor;
    if (input.receptor !== undefined) patch.receptor = input.receptor;
    if (input.lugar !== undefined) patch.lugar = input.lugar;
    if (input.bankAccountId !== undefined) patch.bankAccountId = input.bankAccountId;
    if (input.cardId !== undefined || input.type !== undefined) {
      patch.cardId = effective.type === "INCOME" ? null : (effective.cardId ?? null);
    }

    const changes: StatementChange[] = [];
    const joined: StatementChange | null =
      statementCurrency && closed
        ? { statement: closed, kind: "JOIN", delta: signedAmount(effective) }
        : null;
    const keepsStatement = stays && statementCurrency !== null;
    if (oldStatement && oldSettlement !== "UNPAID") {
      const removed = subtractMoney("0", signedAmount(current));
      const delta = keepsStatement ? addMoney(removed, signedAmount(effective)) : removed;
      if (!toMoney(delta).isZero()) {
        changes.push({ statement: oldStatement, kind: "CHANGE", delta });
      }
    }
    const oldScope = {
      userId,
      accountId: oldAccountId ?? "",
      accountCurrency: oldAccount?.currency ?? current.currency,
    };
    const newScope = {
      userId,
      accountId: effective.bankAccountId,
      accountCurrency: newAccount?.currency ?? effective.currency,
    };
    if (changes.length > 0 || joined) {
      assertAnswered(
        [
          ...(await statementQuestions(this.statements, oldScope, changes)),
          ...(joined ? await statementQuestions(this.statements, newScope, [joined]) : []),
        ],
        input.statementAnswers,
      );
    }
    const joinedStatement = joined && joins ? joined : null;
    // One list per account, so its statements are locked in order.
    const corrections = sameAccount
      ? [{ scope: oldScope, changes: joinedStatement ? [...changes, joinedStatement] : changes }]
      : [
          { scope: oldScope, changes },
          { scope: newScope, changes: joinedStatement ? [joinedStatement] : [] },
        ];

    if (!keepsStatement) {
      // Re-link (or unlink) the billing period this movement contributes to. Moving to another
      // account never keeps a link to the old account's period (security run-4 hardening).
      if (!statementCurrency) {
        if (current.creditStatementId) patch.creditStatementId = null;
      } else if (joinedStatement) {
        patch.creditStatementId = joinedStatement.statement.id;
      } else {
        patch.creditStatementId = (
          await this.statements.findOrCreateOpenForAccount(
            effective.bankAccountId,
            accountCreatedAt,
            statementCurrency,
            // "Va en la próxima": the one receiving today's movements.
            joined ? new Date() : occurredAt,
          )
        ).id;
      }
      const pinned = joined !== null && joinedStatement === null;
      if (pinned !== (snapshot.statementPinned ?? false)) patch.statementPinned = pinned;
    }

    const creditUsedDeltas: { accountId: string; delta: string }[] = [];
    const oldPool = poolShare(oldSettlement, oldContribution);
    const newPool = poolShare(
      keepsStatement ? oldSettlement : (joinedStatement?.statement.settlement ?? "UNPAID"),
      newContribution,
    );
    if (oldAccountId && sameAccount) {
      const netDelta = subtractMoney(newPool, oldPool);
      if (netDelta !== "0") creditUsedDeltas.push({ accountId: oldAccountId, delta: netDelta });
    } else {
      if (oldAccountId && oldPool !== "0") {
        creditUsedDeltas.push({ accountId: oldAccountId, delta: subtractMoney("0", oldPool) });
      }
      if (effective.bankAccountId && newPool !== "0") {
        creditUsedDeltas.push({ accountId: effective.bankAccountId, delta: newPool });
      }
    }

    // Cash moves independently of the credit pool: undo the old movement on the
    // old account, apply the new one on the (possibly different) new account.
    // Same account and same figures cancels out to nothing. A movement charged
    // to a credit line contributes "0" on its side, so switching a purchase from
    // a debit card to a credit one refunds the balance and vice versa.
    const balanceDeltas: { accountId: string; delta: string }[] = [];
    const oldCash = oldAccountId
      ? reverseCashDelta(current.type, current.amount, oldAccount, oldCard)
      : "0";
    if (oldAccountId && oldCash !== "0") {
      balanceDeltas.push({ accountId: oldAccountId, delta: oldCash });
    }
    const newCash = effective.bankAccountId
      ? cashDelta(effective.type, effective.amount, newAccount, newCard)
      : "0";
    if (effective.bankAccountId && newCash !== "0") {
      balanceDeltas.push({ accountId: effective.bankAccountId, delta: newCash });
    }

    // Spec 019: a prepago's own movement is fully editable (FR-012) — never
    // read-only like an instalment payment. Its amount changing must reconcile
    // the period it abonó in the SAME transaction as this save.
    const snap = snapshot;
    const prepaymentReversal = snap.prepaymentStatementId
      ? {
          accountId: snap.prepaymentAccountId!,
          statementId: snap.prepaymentStatementId,
          oldAmount: current.amount,
          deferred: snap.prepaymentDeferred ?? false,
          newAmount: effective.amount,
        }
      : null;

    return {
      current,
      patch,
      creditUsedDeltas,
      balanceDeltas,
      prepaymentReversal,
      recheckUsage,
      corrections,
    };
  }

  protected async handle(
    command: UpdateTransactionCommand,
    context: Context,
  ): Promise<HandleResult<transactions.Transaction>> {
    const reversal = context.prepaymentReversal;
    return this.prisma.$transaction(async (tx) => {
      // Security run-3: the accounts this edit moves money on are locked first and the net effect
      // checked on them; then the sums of other movements are read again. Before, every check
      // read a copy another write could change at the same moment.
      // (Statements are always locked before accounts, spec 045.)
      const planned: { scope: StatementScope; corrections: PlannedCorrection[] }[] = [];
      for (const { scope, changes } of context.corrections) {
        planned.push({
          scope,
          corrections: await planCorrectionsWithTx(
            this.statements,
            tx,
            scope,
            changes,
            command.input.statementAnswers ?? [],
          ),
        });
      }
      await assertAccountEffectsLocked(this.accounts, tx, command.userId, [
        ...planned.flatMap((p) => correctionEffects(p.corrections)),
        ...context.balanceDeltas.map((d) => ({ accountId: d.accountId, cash: d.delta })),
        ...context.creditUsedDeltas.map((d) => ({ accountId: d.accountId, pool: d.delta })),
      ]);
      if (context.recheckUsage) await context.recheckUsage();
      const row = await this.repo.saveUpdateWithTx(
        tx,
        command.userId,
        command.id,
        context.patch,
        context.creditUsedDeltas,
        context.balanceDeltas,
      );
      if (!row) throw new TransactionNotFoundError();
      for (const { scope, corrections } of planned) {
        await applyCorrectionsWithTx(
          {
            statements: this.statements,
            accounts: this.accounts,
            transactions: this.transactionWriter,
          },
          tx,
          scope,
          corrections,
        );
      }
      if (reversal) {
        await this.transactionWriter.updatePrepaymentIncomeWithTx(tx, command.userId, row.id, {
          amount: row.amount,
          occurredAt: new Date(row.toContract().occurredAt),
        });
        await reconcilePrepaymentWithTx(
          {
            statements: this.statements,
            accounts: this.accounts,
            transactions: this.transactionWriter,
          },
          tx,
          { userId: command.userId, ...reversal },
        );
      }
      return { result: row.toContract(), events: [] };
    });
  }
}
