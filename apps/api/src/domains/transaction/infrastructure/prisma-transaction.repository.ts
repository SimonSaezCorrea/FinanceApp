import { Inject, Injectable } from "@nestjs/common";
import { type Prisma, TransactionType } from "@prisma/client";
import { toMoney } from "@finance/money";

import { PrismaService } from "../../../infra/prisma/prisma.service";
import { excludeInternalFlows } from "../application/queries/transaction-list-filter";
import { STILL_OWED } from "./prisma-transaction-sums.repository";
import { buildTransactionWhere } from "./transaction-where";
import {
  BANK_ACCOUNT_REPOSITORY,
  type BankAccountRepositoryPort,
} from "../../bank-account/domain/ports/bank-account.repository.port";
import type { LegDelta } from "../domain/balance-delta";
import { Transaction, type TransactionProps } from "../domain/transaction.aggregate";
import type {
  TransactionListFilter,
  TransactionPage,
  TransactionPageRequest,
  TransactionRepositoryPort,
  TransactionSummaryResult,
  TransferLegPatch,
  TransferPair,
} from "../domain/ports/transaction.repository.port";

/** A transfer leg's patch as Prisma update data — the account is a relation. */
function legData(patch: TransferLegPatch): Prisma.TransactionUpdateInput {
  const data: Prisma.TransactionUpdateInput = {};
  if (patch.amount !== undefined) data.amount = patch.amount;
  if (patch.currency !== undefined) data.currency = patch.currency;
  if (patch.occurredAt !== undefined) data.occurredAt = patch.occurredAt;
  if (patch.categoryId !== undefined) {
    data.category = patch.categoryId ? { connect: { id: patch.categoryId } } : { disconnect: true };
  }
  if (patch.description !== undefined) data.description = patch.description;
  if (patch.observation !== undefined) data.observation = patch.observation;
  if (patch.emisor !== undefined) data.emisor = patch.emisor;
  if (patch.receptor !== undefined) data.receptor = patch.receptor;
  if (patch.lugar !== undefined) data.lugar = patch.lugar;
  if (patch.bankAccountId) data.bankAccount = { connect: { id: patch.bankAccountId } };
  if (patch.creditStatementId !== undefined) {
    data.creditStatement = patch.creditStatementId
      ? { connect: { id: patch.creditStatementId } }
      : { disconnect: true };
  }
  return data;
}

type Row = NonNullable<Awaited<ReturnType<PrismaService["transaction"]["findFirst"]>>>;

/** Shared by `saveUpdate`/`saveUpdateWithTx` — turns a domain patch into Prisma
 * update data (relations connected/disconnected, scalars set only when present). */
function patchToUpdateInput(
  patch: Partial<Omit<TransactionProps, "id" | "userId" | "createdAt" | "updatedAt">> & {
    bankAccountId?: string | null;
    cardId?: string | null;
    creditStatementId?: string | null;
  },
): Prisma.TransactionUpdateInput {
  const data: Prisma.TransactionUpdateInput = {};
  if (patch.type !== undefined) data.type = patch.type;
  if (patch.amount !== undefined) data.amount = patch.amount;
  if (patch.currency !== undefined) data.currency = patch.currency;
  if (patch.occurredAt !== undefined) data.occurredAt = patch.occurredAt;
  if (patch.categoryId !== undefined) {
    data.category = patch.categoryId ? { connect: { id: patch.categoryId } } : { disconnect: true };
  }
  if (patch.description !== undefined) data.description = patch.description;
  if (patch.observation !== undefined) data.observation = patch.observation;
  if (patch.emisor !== undefined) data.emisor = patch.emisor;
  if (patch.receptor !== undefined) data.receptor = patch.receptor;
  if (patch.lugar !== undefined) data.lugar = patch.lugar;
  if (patch.bankAccountId) {
    data.bankAccount = { connect: { id: patch.bankAccountId } };
  }
  if (patch.cardId !== undefined) {
    data.card = patch.cardId ? { connect: { id: patch.cardId } } : { disconnect: true };
  }
  if (patch.creditStatementId !== undefined) {
    data.creditStatement = patch.creditStatementId
      ? { connect: { id: patch.creditStatementId } }
      : { disconnect: true };
  }
  if (patch.statementPinned !== undefined) data.statementPinned = patch.statementPinned;
  if (patch.recurringExpenseId !== undefined) {
    data.recurringExpense = patch.recurringExpenseId
      ? { connect: { id: patch.recurringExpenseId } }
      : { disconnect: true };
  }
  return data;
}

function rowToProps(row: Row): TransactionProps {
  return {
    id: row.id,
    userId: row.userId,
    type: row.type,
    amount: row.amount.toString(),
    currency: row.currency,
    occurredAt: row.occurredAt,
    categoryId: row.categoryId,
    description: row.description,
    observation: row.observation,
    emisor: row.emisor,
    receptor: row.receptor,
    lugar: row.lugar,
    bankAccountId: row.bankAccountId,
    cardId: row.cardId,
    financeCharge: row.financeCharge,
    installmentPlanId: row.installmentPlanId,
    creditStatementId: row.creditStatementId,
    transferGroupId: row.transferGroupId,
    debtId: row.debtId,
    recurringExpenseId: row.recurringExpenseId,
    savingsEntryId: row.savingsEntryId,
    savingsGoalId: row.savingsGoalId,
    prepaymentStatementId: row.prepaymentStatementId,
    prepaymentAccountId: row.prepaymentAccountId,
    prepaymentDeferred: row.prepaymentDeferred,
    settlesStatementId: row.settlesStatementId,
    settlementPairId: row.settlementPairId,
    statementPinned: row.statementPinned,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

/** One `{currency, income, expense}` row per currency out of Prisma's
 * `groupBy(currency, type)` shape (which yields up to two rows per currency). */
function foldCurrencyTotals(
  grouped: { currency: string; type: TransactionType; _sum: { amount: unknown } }[],
): { currency: string; income: string; expense: string }[] {
  const byCurrency = new Map<string, { income: string; expense: string }>();
  for (const row of grouped) {
    const entry = byCurrency.get(row.currency) ?? { income: "0", expense: "0" };
    const sum = row._sum.amount?.toString() ?? "0";
    if (row.type === TransactionType.INCOME) entry.income = sum;
    else entry.expense = sum;
    byCurrency.set(row.currency, entry);
  }
  return [...byCurrency.entries()].map(([currency, sums]) => ({ currency, ...sums }));
}

/**
 * Adapter — the ONLY file that touches `prisma.transaction`. A movement's write
 * can also move the account's shared credit pool; that update belongs to the
 * `bank-account` table, so it goes through ITS port
 * (`incrementCreditUsedWithTx`) inside the same `prisma.$transaction` this
 * adapter opens — FR-020 atomicity without either domain reaching into the
 * other's table.
 */
@Injectable()
export class PrismaTransactionRepository implements TransactionRepositoryPort {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(BANK_ACCOUNT_REPOSITORY) private readonly accounts: BankAccountRepositoryPort,
  ) {}

  /** Shared `where` builder so a page and its summary can never disagree. */
  private buildWhere(userId: string, where: TransactionListFilter): Prisma.TransactionWhereInput {
    return buildTransactionWhere(userId, where);
  }

  /**
   * Keyset pagination on `(occurredAt desc, id desc)` rather than offset:
   * movements are created and deleted while the user scrolls, and an offset
   * would then skip or repeat rows across pages. `id` breaks ties so the sort
   * is total — two movements on the same date would otherwise have no stable
   * order to resume from.
   */
  async list(
    userId: string,
    where: TransactionListFilter,
    page?: TransactionPageRequest,
  ): Promise<TransactionPage> {
    const prismaWhere = this.buildWhere(userId, where);
    const cursor = page?.cursor;
    if (cursor) {
      prismaWhere.OR = [
        { occurredAt: { lt: cursor.occurredAt } },
        { occurredAt: cursor.occurredAt, id: { lt: cursor.id } },
      ];
    }

    const limit = page?.limit;
    const rows = await this.prisma.transaction.findMany({
      where: prismaWhere,
      orderBy: [{ occurredAt: "desc" }, { id: "desc" }],
      // One extra row is a cheap "is there another page?" probe — it's dropped
      // below and never reaches the caller.
      ...(limit ? { take: limit + 1 } : {}),
    });

    const hasMore = limit !== undefined && rows.length > limit;
    const pageRows = hasMore ? rows.slice(0, limit) : rows;
    const last = pageRows[pageRows.length - 1];
    return {
      items: pageRows.map((r) => Transaction.fromPersistence(rowToProps(r))),
      nextCursor: hasMore && last ? { occurredAt: last.occurredAt, id: last.id } : null,
    };
  }

  async summary(
    userId: string,
    where: TransactionListFilter,
    internalCategoryIds: string[] = [],
  ): Promise<TransactionSummaryResult> {
    const prismaWhere = this.buildWhere(userId, where);
    // Money moved between the user's own accounts is neither income nor expense,
    // so the TOTALS and the category vocabulary drop it — but `total` does NOT:
    // both legs are real rows of the set the list is paging through.
    // The same goes for paying a credit card (see `excludeInternalFlows`).
    const aggregateWhere = { AND: [prismaWhere, excludeInternalFlows(internalCategoryIds)] };
    // Aggregated in the database — summing in JS would mean fetching every row,
    // which is the exact cost pagination exists to avoid.
    const [total, grouped, categories] = await Promise.all([
      this.prisma.transaction.count({ where: prismaWhere }),
      this.prisma.transaction.groupBy({
        by: ["currency", "type"],
        where: aggregateWhere,
        _sum: { amount: true },
      }),
      this.prisma.transaction.findMany({
        // The filter's vocabulary: every category the set holds, the automatic ones
        // (debts, interest, statement payments…) included — they are filterable too.
        where: { AND: [prismaWhere, { categoryId: { not: null } }] },
        distinct: ["categoryId"],
        select: { categoryId: true },
        orderBy: { categoryId: "asc" },
      }),
    ]);

    return {
      total,
      currencyTotals: foldCurrencyTotals(grouped),
      categoryIds: categories.map((c) => c.categoryId).filter((c): c is string => c !== null),
    };
  }

  async findOne(userId: string, id: string): Promise<Transaction | null> {
    const row = await this.prisma.transaction.findFirst({ where: { id, userId } });
    return row ? Transaction.fromPersistence(rowToProps(row)) : null;
  }

  async sumsForAccountCurrency(
    userId: string,
    accountId: string,
    currency: string,
    excludeTxId?: string,
  ): Promise<{ income: string; expense: string }> {
    const grouped = await this.prisma.transaction.groupBy({
      by: ["type"],
      where: {
        userId,
        bankAccountId: accountId,
        currency,
        ...(excludeTxId ? { id: { not: excludeTxId } } : {}),
        ...STILL_OWED,
      },
      _sum: { amount: true },
    });
    const find = (t: TransactionType) =>
      grouped.find((g) => g.type === t)?._sum.amount?.toString() ?? "0";
    return { income: find(TransactionType.INCOME), expense: find(TransactionType.EXPENSE) };
  }

  async sumsForCard(
    userId: string,
    cardId: string,
    currency: string,
    excludeTxId?: string,
    openOnly = false,
  ): Promise<{ income: string; expense: string }> {
    const grouped = await this.prisma.transaction.groupBy({
      by: ["type"],
      where: {
        userId,
        cardId,
        currency,
        ...(excludeTxId ? { id: { not: excludeTxId } } : {}),
        ...(openOnly ? STILL_OWED : {}),
      },
      _sum: { amount: true },
    });
    const find = (t: TransactionType) =>
      grouped.find((g) => g.type === t)?._sum.amount?.toString() ?? "0";
    return { income: find(TransactionType.INCOME), expense: find(TransactionType.EXPENSE) };
  }
  /** Opens its own transaction. Kept as the plain entry point; callers that need
   * to enlist other tables (idempotency's COMPLETED mark) pass their own `tx` to
   * `saveNewWithTx` instead — same pattern as
   * `prisma-installment-plan.repository.ts`'s `create`/`createWithTx`. */
  async saveNew(
    userId: string,
    plan: Omit<TransactionProps, "id" | "createdAt" | "updatedAt">,
    creditUsedDelta: { accountId: string; delta: string } | null,
    balanceDeltas: LegDelta[],
  ): Promise<Transaction> {
    return this.prisma.$transaction((tx) =>
      this.saveNewWithTx(tx, userId, plan, creditUsedDelta, balanceDeltas),
    );
  }

  async saveNewWithTx(
    tx: unknown,
    userId: string,
    plan: Omit<TransactionProps, "id" | "createdAt" | "updatedAt">,
    creditUsedDelta: { accountId: string; delta: string } | null,
    balanceDeltas: LegDelta[],
  ): Promise<Transaction> {
    const client = tx as PrismaService;
    const row = await client.transaction.create({
      data: {
        userId,
        type: plan.type,
        amount: plan.amount,
        currency: plan.currency,
        occurredAt: plan.occurredAt,
        categoryId: plan.categoryId,
        description: plan.description,
        observation: plan.observation,
        emisor: plan.emisor,
        receptor: plan.receptor,
        lugar: plan.lugar,
        bankAccountId: plan.bankAccountId,
        cardId: plan.cardId,
        financeCharge: plan.financeCharge,
        creditStatementId: plan.creditStatementId,
        statementPinned: plan.statementPinned ?? false,
        recurringExpenseId: plan.recurringExpenseId,
      },
    });
    if (creditUsedDelta) {
      await this.accounts.incrementCreditUsedWithTx(
        tx,
        userId,
        creditUsedDelta.accountId,
        creditUsedDelta.delta,
      );
    }
    await this.applyBalanceDeltas(tx, userId, balanceDeltas);
    return Transaction.fromPersistence(rowToProps(row));
  }

  async saveUpdate(
    userId: string,
    id: string,
    patch: Partial<Omit<TransactionProps, "id" | "userId" | "createdAt" | "updatedAt">> & {
      bankAccountId?: string | null;
      cardId?: string | null;
      creditStatementId?: string | null;
    },
    creditUsedDeltas: { accountId: string; delta: string }[],
    balanceDeltas: LegDelta[],
  ): Promise<Transaction | null> {
    const owned = await this.prisma.transaction.findFirst({
      where: { id, userId },
      select: { id: true },
    });
    if (!owned) return null;

    const data = patchToUpdateInput(patch);
    const row = await this.prisma.$transaction((tx) =>
      this.saveUpdateWithTxInternal(tx, userId, id, data, creditUsedDeltas, balanceDeltas),
    );
    return Transaction.fromPersistence(rowToProps(row));
  }

  async saveUpdateWithTx(
    tx: unknown,
    userId: string,
    id: string,
    patch: Partial<Omit<TransactionProps, "id" | "userId" | "createdAt" | "updatedAt">> & {
      bankAccountId?: string | null;
      cardId?: string | null;
      creditStatementId?: string | null;
    },
    creditUsedDeltas: { accountId: string; delta: string }[],
    balanceDeltas: LegDelta[],
  ): Promise<Transaction | null> {
    const data = patchToUpdateInput(patch);
    const row = await this.saveUpdateWithTxInternal(
      tx as PrismaService,
      userId,
      id,
      data,
      creditUsedDeltas,
      balanceDeltas,
    );
    return Transaction.fromPersistence(rowToProps(row));
  }

  /** Shared body of `saveUpdate`/`saveUpdateWithTx` — the former opens its own
   * `$transaction` and calls this with it, the latter is handed the caller's. */
  private async saveUpdateWithTxInternal(
    tx: unknown,
    userId: string,
    id: string,
    data: Prisma.TransactionUpdateInput,
    creditUsedDeltas: { accountId: string; delta: string }[],
    balanceDeltas: LegDelta[],
  ): Promise<Row> {
    const client = tx as PrismaService;
    const updated = await client.transaction.update({ where: { id, userId }, data });
    for (const d of creditUsedDeltas) {
      if (d.delta === "0") continue;
      await this.accounts.incrementCreditUsedWithTx(tx, userId, d.accountId, d.delta);
    }
    await this.applyBalanceDeltas(tx, userId, balanceDeltas);
    return updated;
  }

  async removeWithCreditAdjustment(
    userId: string,
    id: string,
    creditUsedDelta: { accountId: string; delta: string } | null,
    balanceDeltas: LegDelta[],
  ): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      const result = await tx.transaction.deleteMany({ where: { id, userId } });
      if (result.count === 0) return false;
      await this.removeWithTxInternal(tx, userId, creditUsedDelta, balanceDeltas);
      return true;
    });
  }

  async removeWithTx(
    tx: unknown,
    userId: string,
    id: string,
    creditUsedDelta: { accountId: string; delta: string } | null,
    balanceDeltas: LegDelta[],
  ): Promise<boolean> {
    const client = tx as PrismaService;
    const result = await client.transaction.deleteMany({ where: { id, userId } });
    if (result.count === 0) return false;
    await this.removeWithTxInternal(client, userId, creditUsedDelta, balanceDeltas);
    return true;
  }

  private async removeWithTxInternal(
    tx: unknown,
    userId: string,
    creditUsedDelta: { accountId: string; delta: string } | null,
    balanceDeltas: LegDelta[],
  ): Promise<void> {
    if (creditUsedDelta && creditUsedDelta.delta !== "0") {
      await this.accounts.incrementCreditUsedWithTx(
        tx,
        userId,
        creditUsedDelta.accountId,
        creditUsedDelta.delta,
      );
    }
    await this.applyBalanceDeltas(tx, userId, balanceDeltas);
  }

  async findSettlementPair(
    userId: string,
    settlementPairId: string,
  ): Promise<{ expense: Transaction; income: Transaction } | null> {
    const rows = await this.prisma.transaction.findMany({ where: { userId, settlementPairId } });
    const expense = rows.find((r) => r.type === "EXPENSE");
    const income = rows.find((r) => r.type === "INCOME");
    if (rows.length !== 2 || !expense || !income) return null;
    return {
      expense: Transaction.fromPersistence(rowToProps(expense)),
      income: Transaction.fromPersistence(rowToProps(income)),
    };
  }

  async findTransferGroup(userId: string, transferGroupId: string): Promise<TransferPair | null> {
    const rows = await this.prisma.transaction.findMany({
      where: { userId, transferGroupId },
    });
    return this.toPair(transferGroupId, rows);
  }

  /** Both legs and both balance moves in ONE `$transaction` — a half-written
   *  transfer would be money that vanished from one account without arriving. */
  async saveTransferPair(
    userId: string,
    outgoing: Omit<TransactionProps, "id" | "createdAt" | "updatedAt">,
    incoming: Omit<TransactionProps, "id" | "createdAt" | "updatedAt">,
    balanceDeltas: LegDelta[],
  ): Promise<TransferPair> {
    return this.prisma.$transaction((tx) =>
      this.saveTransferPairWithTx(tx, userId, outgoing, incoming, balanceDeltas),
    );
  }

  async saveTransferPairWithTx(
    tx: unknown,
    userId: string,
    outgoing: Omit<TransactionProps, "id" | "createdAt" | "updatedAt">,
    incoming: Omit<TransactionProps, "id" | "createdAt" | "updatedAt">,
    balanceDeltas: LegDelta[],
  ): Promise<TransferPair> {
    const client = tx as PrismaService;
    const groupId = outgoing.transferGroupId!;
    const rows = [];
    for (const leg of [outgoing, incoming]) {
      rows.push(
        await client.transaction.create({
          data: {
            userId,
            type: leg.type,
            amount: leg.amount,
            currency: leg.currency,
            occurredAt: leg.occurredAt,
            categoryId: leg.categoryId,
            description: leg.description,
            observation: leg.observation,
            emisor: leg.emisor,
            receptor: leg.receptor,
            lugar: leg.lugar,
            bankAccountId: leg.bankAccountId,
            // Never a card (FR-019). A leg on a credit card account (paying the
            // card, or a cash advance) joins its open billing period like any
            // other movement there; every other leg carries none.
            creditStatementId: leg.creditStatementId,
            transferGroupId: leg.transferGroupId,
          },
        }),
      );
    }
    await this.applyBalanceDeltas(tx, userId, balanceDeltas);
    return this.toPair(groupId, rows)!;
  }

  async updateTransferPair(
    userId: string,
    transferGroupId: string,
    outgoing: TransferLegPatch,
    incoming: TransferLegPatch,
    balanceDeltas: LegDelta[],
  ): Promise<TransferPair | null> {
    return this.prisma.$transaction((tx) =>
      this.updateTransferPairWithTx(tx, userId, transferGroupId, outgoing, incoming, balanceDeltas),
    );
  }

  async updateTransferPairWithTx(
    tx: unknown,
    userId: string,
    transferGroupId: string,
    outgoing: TransferLegPatch,
    incoming: TransferLegPatch,
    balanceDeltas: LegDelta[],
  ): Promise<TransferPair | null> {
    const client = tx as PrismaService;
    const existing = await client.transaction.findMany({
      where: { userId, transferGroupId },
      select: { id: true, type: true },
    });
    const outId = existing.find((r) => r.type === TransactionType.EXPENSE)?.id;
    const inId = existing.find((r) => r.type === TransactionType.INCOME)?.id;
    if (!outId || !inId) return null;

    const updated = [];
    for (const [id, patch] of [
      [outId, outgoing],
      [inId, incoming],
    ] as [string, TransferLegPatch][]) {
      updated.push(
        await client.transaction.update({ where: { id, userId }, data: legData(patch) }),
      );
    }
    await this.applyBalanceDeltas(client, userId, balanceDeltas);
    return this.toPair(transferGroupId, updated);
  }

  async removeTransferPair(
    userId: string,
    transferGroupId: string,
    balanceDeltas: LegDelta[],
  ): Promise<boolean> {
    return this.prisma.$transaction((tx) =>
      this.removeTransferPairWithTx(tx, userId, transferGroupId, balanceDeltas),
    );
  }

  async removeTransferPairWithTx(
    tx: unknown,
    userId: string,
    transferGroupId: string,
    balanceDeltas: LegDelta[],
  ): Promise<boolean> {
    const client = tx as PrismaService;
    const result = await client.transaction.deleteMany({ where: { userId, transferGroupId } });
    if (result.count === 0) return false;
    await this.applyBalanceDeltas(client, userId, balanceDeltas);
    return true;
  }

  /** Sorts the two rows of a group into their roles. */
  private toPair(transferGroupId: string, rows: Row[]): TransferPair | null {
    const outgoing = rows.find((r) => r.type === TransactionType.EXPENSE);
    const incoming = rows.find((r) => r.type === TransactionType.INCOME);
    if (!outgoing || !incoming) return null;
    return {
      transferGroupId,
      outgoing: Transaction.fromPersistence(rowToProps(outgoing)),
      incoming: Transaction.fromPersistence(rowToProps(incoming)),
    };
  }

  /** Cash-balance moves go through the `bank-account` port, inside whichever
   *  `$transaction` the caller opened — one table, one adapter, still atomic. */
  private async applyBalanceDeltas(tx: unknown, userId: string, deltas: LegDelta[]): Promise<void> {
    for (const d of deltas) {
      if (toMoney(d.delta).isZero()) continue;
      if (d.pool) await this.accounts.incrementCreditUsedWithTx(tx, userId, d.accountId, d.delta);
      else await this.accounts.incrementBalanceWithTx(tx, userId, d.accountId, d.delta);
    }
  }
}
