import { Inject, Injectable } from "@nestjs/common";
import { CommandHandler, EventBus } from "@nestjs/cqrs";

import type { imports } from "@finance/contracts";
import { addMoney } from "@finance/money";

import {
  BANK_ACCOUNT_REPOSITORY,
  type BankAccountRepositoryPort,
} from "../../../bank-account/domain/ports/bank-account.repository.port";
import {
  CARD_ACCOUNT_REPOSITORY,
  type CardAccountRepositoryPort,
} from "../../../card-account/domain/ports/card-account.repository.port";
import { assertSelectableCategory } from "../../../category/domain/category-policy";
import {
  CARD_LIMIT_REPOSITORY,
  type CardLimitRepositoryPort,
} from "../../../card-limit/domain/ports/card-limit.repository.port";
import {
  TRANSACTION_REPOSITORY,
  type TransactionRepositoryPort,
} from "../../../transaction/domain/ports/transaction.repository.port";
import {
  CATEGORY_LOOKUP,
  type CategoryLookupPort,
} from "../../../category/domain/ports/category-lookup.port";
import {
  CREDIT_STATEMENT_REPOSITORY,
  type CreditStatementRepositoryPort,
} from "../../../credit-statement/domain/ports/credit-statement.repository.port";
import {
  IDEMPOTENCY_RECORD_REPOSITORY,
  type IdempotencyRecordRepositoryPort,
} from "../../../idempotency-record/domain/ports/idempotency-record.repository.port";
import { loadAccountContext } from "../../../transaction/application/account-context.loader";
import { AccountNotFoundError } from "../../../transaction/domain/errors";
import {
  TRANSACTION_WRITER_REPOSITORY,
  type TransactionWriterRepositoryPort,
} from "../../../transaction/domain/ports/transaction-writer.repository.port";
import type { HandleResult } from "../../../../infra/cqrs/base-command.handler";
import {
  BaseIdempotentCommandHandler,
  type CompleteFn,
} from "../../../../infra/cqrs/base-idempotent-command.handler";
import { generateRowId } from "../../../../infra/id/generate-row-id";
import {
  CUSTOM_FIELD_REPOSITORY,
  type CustomFieldRepositoryPort,
} from "../../../custom-field/domain/ports/custom-field.repository.port";
import {
  TRANSACTION_FIELD_VALUE_REPOSITORY,
  type TransactionFieldValueRepositoryPort,
} from "../../../transaction-field-value/domain/ports/transaction-field-value.repository.port";
import { PrismaService } from "../../../../infra/prisma/prisma.service";
import { planImport, type ImportCard, type ImportPlan } from "../../domain/import-plan";
import type { CreditStatement } from "../../../credit-statement/domain/credit-statement.aggregate";
import { closedStatementFor } from "../../../credit-statement/domain/statement-membership";
import {
  applyCorrectionsWithTx,
  assertAnswered,
  correctionEffects,
  planCorrectionsWithTx,
  signedAmount,
  statementQuestions,
  type StatementChange,
} from "../../../credit-statement/application/statement-correction";
import { assertAccountEffectsLocked } from "../../../transaction/application/account-limits";
import { ImportTransactionsCommand } from "./import-transactions.command";

interface Context {
  plan: ImportPlan;
  currency: string;
  /** Where each row goes (null = in no period), by its position. */
  placement: { creditStatementId: string | null; statementPinned: boolean }[];
  scope: { userId: string; accountId: string; accountCurrency: string };
  /** Spec 045: the closed statements some rows go in, each corrected once. */
  changes: StatementChange[];
}

/**
 * Imports a spreadsheet's movements into ONE account, applied exactly like
 * movements created by hand (`planImport` runs `MovementPolicy` row by row over
 * a running balance/credit pool). All-or-nothing: the rows, the balance delta,
 * the credit-pool delta and the idempotency mark commit in one `$transaction` —
 * as a bulk insert plus ONE increment each, so a year of movements isn't a few
 * thousand round trips.
 *
 * Retry-safe (Constitution VII, form (c)): same `Idempotency-Key` protocol as
 * `POST /transactions` — a double click or a retried request can't import the
 * file twice. Re-importing the SAME file later is a new attempt and does import
 * it again; duplicate detection was deliberately left out (two identical coffees
 * on the same day are real).
 */
@Injectable()
@CommandHandler(ImportTransactionsCommand)
export class ImportTransactionsHandler extends BaseIdempotentCommandHandler<
  ImportTransactionsCommand,
  imports.ImportResult,
  Context
> {
  protected readonly operation = "import.transactions";
  protected override readonly successStatus = 201;

  constructor(
    eventBus: EventBus,
    @Inject(IDEMPOTENCY_RECORD_REPOSITORY) records: IdempotencyRecordRepositoryPort,
    @Inject(BANK_ACCOUNT_REPOSITORY) private readonly accounts: BankAccountRepositoryPort,
    @Inject(CARD_ACCOUNT_REPOSITORY) private readonly cards: CardAccountRepositoryPort,
    @Inject(CARD_LIMIT_REPOSITORY) private readonly cardLimits: CardLimitRepositoryPort,
    @Inject(TRANSACTION_REPOSITORY) private readonly movements: TransactionRepositoryPort,
    @Inject(CREDIT_STATEMENT_REPOSITORY) private readonly statements: CreditStatementRepositoryPort,
    @Inject(TRANSACTION_WRITER_REPOSITORY)
    private readonly transactions: TransactionWriterRepositoryPort,
    @Inject(CATEGORY_LOOKUP) private readonly categories: CategoryLookupPort,
    @Inject(CUSTOM_FIELD_REPOSITORY) private readonly fields: CustomFieldRepositoryPort,
    @Inject(TRANSACTION_FIELD_VALUE_REPOSITORY)
    private readonly fieldValues: TransactionFieldValueRepositoryPort,
    private readonly prisma: PrismaService,
  ) {
    super(eventBus, records);
  }

  protected requestBody(command: ImportTransactionsCommand): unknown {
    return command.input;
  }

  protected async loadContext(command: ImportTransactionsCommand): Promise<Context> {
    const { input, userId } = command;
    // Ownership first (Principle II): a foreign account is simply not found.
    const account = await this.accounts.findById(userId, input.bankAccountId);
    const loaded = account
      ? await loadAccountContext(this.accounts, userId, input.bankAccountId)
      : null;
    if (!account || !loaded) throw new AccountNotFoundError();

    // Same category rule as a single movement, once per distinct (category, type).
    const checks = new Set(
      input.rows.filter((r) => r.categoryId).map((r) => `${r.categoryId}|${r.type}`),
    );
    for (const check of checks) {
      const [categoryId, type] = check.split("|") as [string, "INCOME" | "EXPENSE"];
      await assertSelectableCategory(this.categories, userId, categoryId, type);
    }

    const currency = account.snapshot().currency;
    const cards = await this.accountCards(userId, input.bankAccountId, currency);
    // Spec 045: rows dated inside a statement already closed — asked once per statement.
    const now = new Date();
    const statements =
      loaded.context.type === "CREDIT_CARD"
        ? await this.statements.listForAccount(userId, input.bankAccountId)
        : [];
    const closedFor = (occurredAt: Date) =>
      closedStatementFor(statements, currency, occurredAt, now);
    const goesIn = (statement: CreditStatement) =>
      input.statementAnswers?.find((a) => a.statementId === statement.id)?.include !== false;
    const plan = planImport(
      input.rows,
      { ...loaded.context, currency },
      cards,
      await this.fields.listForUser(userId),
      (occurredAt) => {
        const closed = closedFor(occurredAt);
        return closed !== null && closed.settlement === "FULL" && goesIn(closed);
      },
    );

    const scope = { userId, accountId: input.bankAccountId, accountCurrency: currency };
    const closedOf = plan.rows.map((r) => (r.drawsOnCredit ? closedFor(r.occurredAt) : null));
    const byStatement = new Map<string, StatementChange>();
    plan.rows.forEach((row, i) => {
      const statement = closedOf[i];
      if (!statement) return;
      const delta = byStatement.get(statement.id)?.delta ?? "0";
      byStatement.set(statement.id, {
        statement,
        kind: "JOIN",
        delta: addMoney(delta, signedAmount(row)),
      });
    });
    const asked = [...byStatement.values()];
    if (asked.length > 0) {
      assertAnswered(
        await statementQuestions(this.statements, scope, asked),
        input.statementAnswers,
      );
    }
    const inside = (i: number) => closedOf[i] && goesIn(closedOf[i]);

    const openId = plan.rows.some((r, i) => r.drawsOnCredit && !inside(i))
      ? (
          await this.statements.findOrCreateOpenForAccount(
            input.bankAccountId,
            loaded.createdAt,
            currency,
          )
        ).id
      : null;

    return {
      plan,
      currency,
      placement: plan.rows.map((r, i) => ({
        creditStatementId: !r.drawsOnCredit ? null : inside(i) ? closedOf[i]!.id : openId,
        statementPinned: closedOf[i] !== null && !inside(i),
      })),
      scope,
      changes: asked.filter((c) => goesIn(c.statement)),
    };
  }

  protected async handleIdempotent(
    command: ImportTransactionsCommand,
    context: Context,
    complete: CompleteFn<imports.ImportResult>,
  ): Promise<HandleResult<imports.ImportResult>> {
    const { userId, input } = command;
    const { plan } = context;

    // Ids minted here so the custom field values can name their movement.
    const ids = plan.rows.map(() => generateRowId());
    const result = await this.prisma.$transaction(async (tx) => {
      const corrections = await planCorrectionsWithTx(
        this.statements,
        tx,
        context.scope,
        context.changes,
        input.statementAnswers ?? [],
      );
      await assertAccountEffectsLocked(this.accounts, tx, userId, correctionEffects(corrections));
      const imported = await this.transactions.createManyWithTx(
        tx,
        plan.rows.map((r, i) => ({
          id: ids[i],
          userId,
          bankAccountId: input.bankAccountId,
          type: r.type,
          amount: r.amount,
          currency: context.currency,
          occurredAt: r.occurredAt,
          description: r.description,
          observation: r.observation,
          emisor: r.emisor,
          receptor: r.receptor,
          lugar: r.lugar,
          categoryId: r.categoryId,
          cardId: r.cardId,
          financeCharge: r.financeCharge,
          ...context.placement[i]!,
        })),
      );
      await applyCorrectionsWithTx(
        {
          statements: this.statements,
          accounts: this.accounts,
          transactions: this.transactions,
        },
        tx,
        context.scope,
        corrections,
      );
      await this.fieldValues.upsertManyWithTx(
        tx,
        userId,
        plan.rows.flatMap((r, i) => r.customFields.map((v) => ({ ...v, transactionId: ids[i]! }))),
      );
      if (Number(plan.cashTotal) !== 0) {
        await this.accounts.incrementBalanceWithTx(tx, userId, input.bankAccountId, plan.cashTotal);
      }
      if (Number(plan.creditTotal) !== 0) {
        await this.accounts.incrementCreditUsedWithTx(
          tx,
          userId,
          input.bankAccountId,
          plan.creditTotal,
        );
      }
      const body = { imported };
      await complete(tx, body);
      return body;
    });

    return { result, events: [] };
  }

  /**
   * Every card of the account, with what the movement rules need to judge a row
   * charged to it: a CREDIT card's own sub-limit in the account's currency (when it
   * has one) and what it still owes against it — the same inputs
   * `CreateTransactionHandler` loads for a single movement.
   */
  private async accountCards(
    userId: string,
    accountId: string,
    currency: string,
  ): Promise<ImportCard[]> {
    const cards = await this.cards.listByAccounts([accountId]);
    const limits = await this.cardLimits.listByCards(cards.map((c) => c.id));
    return Promise.all(
      cards.map(async (c) => {
        const own = limits.find((l) => l.cardId === c.id && l.currency === currency) ?? null;
        const limit =
          c.kind === "CREDIT" && own
            ? { limitAmount: own.limitAmount, usedInitial: own.usedInitial }
            : null;
        const usage = limit
          ? await this.movements.sumsForCard(userId, c.id, currency, undefined, true)
          : { income: "0", expense: "0" };
        return { id: c.id, kind: c.kind, isPrimary: c.isPrimary, limit, usage };
      }),
    );
  }
}
