import { Inject, Injectable } from "@nestjs/common";
import { CommandHandler, EventBus } from "@nestjs/cqrs";

import type { transactions } from "@finance/contracts";

import {
  CATEGORY_LOOKUP,
  type CategoryLookupPort,
} from "../../../category/domain/ports/category-lookup.port";
import { assertSelectableCategory } from "../../../category/domain/category-policy";
import {
  OccurrenceAlreadyRecordedError,
  RecurringExpenseNotFoundError,
} from "../../../recurring-expense/domain/errors";
import {
  RECURRING_EXPENSE_REPOSITORY,
  type RecurringExpenseRepositoryPort,
} from "../../../recurring-expense/domain/ports/recurring-expense.repository.port";
import type { HandleResult } from "../../../../infra/cqrs/base-command.handler";
import {
  BaseIdempotentCommandHandler,
  type CompleteFn,
} from "../../../../infra/cqrs/base-idempotent-command.handler";
import {
  IDEMPOTENCY_RECORD_REPOSITORY,
  type IdempotencyRecordRepositoryPort,
} from "../../../idempotency-record/domain/ports/idempotency-record.repository.port";
import {
  CUSTOM_FIELD_REPOSITORY,
  type CustomFieldRepositoryPort,
} from "../../../custom-field/domain/ports/custom-field.repository.port";
import {
  TRANSACTION_FIELD_VALUE_REPOSITORY,
  type TransactionFieldValueRepositoryPort,
} from "../../../transaction-field-value/domain/ports/transaction-field-value.repository.port";
import { resolveCreationValues, valuesRecord, type CreationValue } from "../custom-field-values";
import { PrismaService } from "../../../../infra/prisma/prisma.service";
import { cashDelta } from "../../domain/balance-delta";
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
import { AccountNotFoundError, CardInactiveError } from "../../domain/errors";
import type {
  AccountContext,
  CardLimitContext,
  ForeignCreditContext,
} from "../../domain/movement-policy";
import { MovementPolicy } from "../../domain/movement-policy";
import { Transaction } from "../../domain/transaction.aggregate";
import {
  TRANSACTION_REPOSITORY,
  type TransactionRepositoryPort,
} from "../../domain/ports/transaction.repository.port";
import { loadAccountContext } from "../account-context.loader";
import { cardLimitUsage } from "../card-limit-usage";
import { assertAccountEffectsLocked } from "../account-limits";
import { foreignCreditContext } from "../credit-pool-usage";
import { CreateTransactionCommand } from "./create-transaction.command";

/** The card as the card repository returns it (it carries `isPrimary`, which card usage reads). */
type LoadedCard = Awaited<ReturnType<CardAccountRepositoryPort["findOnAccount"]>>;

interface Context {
  account: AccountContext;
  card: LoadedCard;
  cardLimit: CardLimitContext | null;
  contribution: string;
  creditStatementId: string | null;
  fieldValues: CreationValue[];
}

/**
 * Creates a movement, enforcing the movement rules (`MovementPolicy`) and, if
 * it draws on a shared credit pool, linking it to the account's currently
 * OPEN billing period and persisting the `creditUsed` delta atomically with
 * the row itself (`saveNewWithTx`, FR-020).
 *
 * Retry-safe (Constitution Principle VII, form (c)): the write and the
 * idempotency record's COMPLETED mark commit in one `$transaction`, opened
 * here rather than inside the repository, so the two can be enlisted together
 * — same convention `installment-plan`'s `CreateInstallmentPlanHandler` uses.
 */
@Injectable()
@CommandHandler(CreateTransactionCommand)
export class CreateTransactionHandler extends BaseIdempotentCommandHandler<
  CreateTransactionCommand,
  transactions.Transaction,
  Context
> {
  protected readonly operation = "transaction.create";
  protected override readonly successStatus = 201;

  constructor(
    eventBus: EventBus,
    @Inject(IDEMPOTENCY_RECORD_REPOSITORY) records: IdempotencyRecordRepositoryPort,
    @Inject(TRANSACTION_REPOSITORY) private readonly repo: TransactionRepositoryPort,
    @Inject(BANK_ACCOUNT_REPOSITORY) private readonly accounts: BankAccountRepositoryPort,
    @Inject(CARD_ACCOUNT_REPOSITORY) private readonly cards: CardAccountRepositoryPort,
    @Inject(CARD_LIMIT_REPOSITORY) private readonly cardLimits: CardLimitRepositoryPort,
    @Inject(CREDIT_STATEMENT_REPOSITORY) private readonly statements: CreditStatementRepositoryPort,
    private readonly prisma: PrismaService,
    @Inject(CATEGORY_LOOKUP) private readonly categories: CategoryLookupPort,
    @Inject(RECURRING_EXPENSE_REPOSITORY)
    private readonly recurring: RecurringExpenseRepositoryPort,
    @Inject(CUSTOM_FIELD_REPOSITORY) private readonly customFieldsRepo: CustomFieldRepositoryPort,
    @Inject(TRANSACTION_FIELD_VALUE_REPOSITORY)
    private readonly fieldValuesRepo: TransactionFieldValueRepositoryPort,
    @Inject(ACCOUNT_CREDIT_LIMIT_REPOSITORY)
    private readonly creditLines: AccountCreditLimitRepositoryPort,
  ) {
    super(eventBus, records);
  }

  protected requestBody(command: CreateTransactionCommand): unknown {
    return command.input;
  }

  protected async loadContext(command: CreateTransactionCommand): Promise<Context> {
    const { input } = command;
    await assertSelectableCategory(this.categories, command.userId, input.categoryId, input.type);
    // Principle II: a series in the body must be the caller's own before it's linked.
    if (
      input.recurringExpenseId &&
      !(await this.recurring.findOne(command.userId, input.recurringExpenseId))
    ) {
      throw new RecurringExpenseNotFoundError();
    }
    const loaded = await loadAccountContext(this.accounts, command.userId, input.bankAccountId);
    if (!loaded) throw new AccountNotFoundError();
    const { context: account, createdAt: accountCreatedAt } = loaded;

    const card = input.cardId
      ? await this.cards.findOnAccount(command.userId, input.bankAccountId, input.cardId)
      : null;
    if (card && !card.isActive) throw new CardInactiveError();
    const cardLimit =
      card?.kind === "CREDIT"
        ? await this.cardLimits.findForCardCurrency(command.userId, input.cardId!, input.currency)
        : null;
    const { contribution, foreign } = await this.validateMovement(
      command,
      account,
      card,
      cardLimit,
    );
    // Contributing movements link live to whichever billing period is
    // currently OPEN for the account — creates one if this is the first
    // contribution since the last close (see `CreditStatement`).
    //
    // Spec 028/039: a movement in ANOTHER currency on a credit card account uses the
    // account's credit in that currency (so it contributes "0" to the pool) and belongs
    // to the OPEN period of THAT currency — its own statement, never the pool's.
    const statementCurrency = billingCurrencyOf(input.currency, account, foreign, contribution);
    const creditStatementId = statementCurrency
      ? (
          await this.statements.findOrCreateOpenForAccount(
            input.bankAccountId,
            accountCreatedAt,
            statementCurrency,
            new Date(input.occurredAt),
          )
        ).id
      : null;

    // Custom fields (specs/036): the defaults that apply plus what the body names.
    // Only on movements a person creates: one a fixed expense records has none.
    const fieldValues = command.recurringDay
      ? []
      : resolveCreationValues(
          await this.customFieldsRepo.listForUser(command.userId),
          { kind: input.type, bankAccountId: input.bankAccountId, cardKind: card?.kind ?? null },
          input.customFields,
        );

    return { account, card, cardLimit, contribution, creditStatementId, fieldValues };
  }

  /** Every movement rule (`MovementPolicy.validate`), with the card's own-limit usage and the
   * account's credit lines in other currencies read now. Run before the transaction and again
   * inside it, on the account row locked there (security run-3): those usages are sums of other
   * movements, which another write could change at the same moment. */
  private async validateMovement(
    command: CreateTransactionCommand,
    account: Context["account"],
    card: Context["card"],
    cardLimit: Context["cardLimit"],
  ) {
    const { input } = command;
    const cardUsage =
      cardLimit && card
        ? await cardLimitUsage(
            { movements: this.repo },
            {
              userId: command.userId,
              accountId: input.bankAccountId,
              accountCurrency: account.currency ?? input.currency,
              card,
              currency: input.currency,
            },
          )
        : { income: "0", expense: "0" };
    const foreign = await foreignCreditContext(
      { lines: this.creditLines, movements: this.repo, statements: this.statements },
      account,
      { userId: command.userId, accountId: input.bankAccountId, currency: input.currency },
    );
    const contribution = MovementPolicy.validate(
      {
        type: input.type,
        bankAccountId: input.bankAccountId,
        cardId: input.cardId,
        amount: input.amount,
        currency: input.currency,
        financeCharge: input.financeCharge,
      },
      account,
      card,
      cardLimit,
      cardUsage,
      "0",
      "0",
      foreign,
    );
    return { contribution, foreign };
  }

  protected async handleIdempotent(
    command: CreateTransactionCommand,
    context: Context,
    complete: CompleteFn<transactions.Transaction>,
  ): Promise<HandleResult<transactions.Transaction>> {
    const { input } = command;
    const cashBalance = cashDelta(input.type, input.amount, context.account, context.card);
    const plan = Transaction.planCreation({
      userId: command.userId,
      type: input.type,
      amount: input.amount,
      currency: input.currency,
      occurredAt: new Date(input.occurredAt),
      categoryId: input.categoryId,
      description: input.description,
      observation: input.observation,
      emisor: input.emisor,
      receptor: input.receptor,
      lugar: input.lugar,
      bankAccountId: input.bankAccountId,
      cardId: input.cardId,
      financeCharge: input.financeCharge,
      creditStatementId: context.creditStatementId,
      recurringExpenseId: input.recurringExpenseId ?? null,
    });

    const result = await this.prisma.$transaction(async (tx) => {
      // Security run-3: the account row locked first, then every rule checked again — the balance
      // and the pool on the locked figures, the card's own limit and the other-currency lines on
      // sums read now. Two movements at once used to each pass a stale check and together go past
      // a limit; now the second waits for the first and sees it.
      await assertAccountEffectsLocked(this.accounts, tx, command.userId, [
        { accountId: input.bankAccountId, cash: cashBalance, pool: context.contribution },
      ]);
      if (context.cardLimit || input.currency !== context.account.currency) {
        await this.validateMovement(command, context.account, context.card, context.cardLimit);
      }
      // A fixed expense's due date is taken in this same transaction, so it is recorded once even
      // with two runs at the same time; if it was already taken, nothing below happens.
      if (command.recurringDay && input.recurringExpenseId) {
        const claimed = await this.recurring.claimOccurrenceWithTx(
          tx,
          command.userId,
          input.recurringExpenseId,
          command.recurringDay,
        );
        if (!claimed) throw new OccurrenceAlreadyRecordedError();
      }
      const row = await this.repo.saveNewWithTx(
        tx,
        command.userId,
        plan,
        context.contribution !== "0"
          ? { accountId: input.bankAccountId, delta: context.contribution }
          : null,
        // The account's cash balance follows every movement that actually
        // moves cash, so it never needs a manual reconciliation: income adds,
        // expense subtracts. A prepaid card is no exception — the money lives
        // in ITS account, same as a debit card's. A CREDIT-kind card is:
        // nothing leaves the account until its statement is paid (`cashDelta`).
        cashBalance !== "0" ? [{ accountId: input.bankAccountId, delta: cashBalance }] : [],
      );
      await this.fieldValuesRepo.upsertManyWithTx(
        tx,
        command.userId,
        context.fieldValues.map((v) => ({ ...v, transactionId: row.id })),
      );
      const contract = { ...row.toContract(), customFields: valuesRecord(context.fieldValues) };
      // MUST be in this same transaction: it is what makes a crash between the
      // write and this mark impossible to observe as "applied but un-marked".
      await complete(tx, contract);
      return contract;
    });

    return { result, events: [] };
  }
}

/**
 * Which billing period a new movement belongs to, by currency — or null when it
 * belongs to none. The account-currency period when it draws on the pool; the
 * period of its own currency when it is a foreign-currency movement on a credit
 * card account with credit in that currency (spec 028, 039).
 */
export function billingCurrencyOf(
  currency: string,
  account: Pick<AccountContext, "type" | "currency">,
  foreign: ForeignCreditContext | null,
  contribution: string,
): string | null {
  const accountCurrency = account.currency ?? currency;
  if (contribution !== "0") return accountCurrency;
  if (account.type === "CREDIT_CARD" && currency !== accountCurrency && foreign?.pool) {
    return currency;
  }
  return null;
}
