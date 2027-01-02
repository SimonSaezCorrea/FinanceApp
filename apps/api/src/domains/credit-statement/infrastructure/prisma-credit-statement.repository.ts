import { Inject, Injectable } from "@nestjs/common";

import { PrismaService } from "../../../infra/prisma/prisma.service";
import {
  INSTALLMENT_PLAN_REPOSITORY,
  type InstallmentPlanRepositoryPort,
} from "../../installment-plan/domain/ports/installment-plan.repository.port";
import {
  TRANSACTION_SUMS_REPOSITORY,
  type TransactionSumsRepositoryPort,
} from "../../transaction/domain/ports/transaction-sums.repository.port";
import { CreditStatement, type CreditStatementProps } from "../domain/credit-statement.aggregate";
import type { CreditStatementLookupPort } from "../domain/ports/credit-statement-lookup.port";
import type { CreditStatementRepositoryPort } from "../domain/ports/credit-statement.repository.port";

type Row = {
  id: string;
  accountId: string;
  periodStart: Date;
  closedAt: Date | null;
  paidAt: Date | null;
  dueDate: Date | null;
  plannedCloseAt: Date | null;
  amount: { toString(): string } | null;
  paidAmount: { toString(): string } | null;
  carriedOverAmount: { toString(): string } | null;
  prepaidAmount: { toString(): string } | null;
  carriedToId: string | null;
  paidFromAccountId: string | null;
  paidTransactionId: string | null;
  currency: string;
  transferredAt: Date | null;
  transferredAmount: { toString(): string } | null;
  transferTransactionId: string | null;
  settlementTransactionId: string | null;
  transferredToId: string | null;
  autoPayMode: "INCLUDED" | "EXCLUDED" | null;
  autoPaid: boolean;
  autoPayError: string | null;
  createdAt: Date;
  updatedAt: Date;
};

function rowToProps(row: Row): CreditStatementProps {
  return {
    id: row.id,
    accountId: row.accountId,
    periodStart: row.periodStart,
    closedAt: row.closedAt,
    paidAt: row.paidAt,
    dueDate: row.dueDate,
    plannedCloseAt: row.plannedCloseAt,
    amount: row.amount?.toString() ?? "0",
    paidAmount: row.paidAmount?.toString() ?? "0",
    carriedOverAmount: row.carriedOverAmount?.toString() ?? "0",
    prepaidAmount: row.prepaidAmount?.toString() ?? "0",
    carriedToId: row.carriedToId,
    paidFromAccountId: row.paidFromAccountId,
    paidTransactionId: row.paidTransactionId,
    currency: row.currency,
    transferredAt: row.transferredAt,
    transferredAmount: row.transferredAmount?.toString() ?? null,
    transferTransactionId: row.transferTransactionId,
    settlementTransactionId: row.settlementTransactionId,
    transferredToId: row.transferredToId,
    autoPayMode: row.autoPayMode,
    autoPaid: row.autoPaid,
    autoPayError: row.autoPayError,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

/** Adapter — the ONLY file that touches `prisma.creditStatement`. A period's
 * live amount is a sum over `transaction`, obtained through that table's own
 * port instead of querying it here. */
@Injectable()
export class PrismaCreditStatementRepository
  implements CreditStatementRepositoryPort, CreditStatementLookupPort
{
  constructor(
    private readonly prisma: PrismaService,
    @Inject(TRANSACTION_SUMS_REPOSITORY) private readonly sums: TransactionSumsRepositoryPort,
    @Inject(INSTALLMENT_PLAN_REPOSITORY) private readonly plans: InstallmentPlanRepositoryPort,
  ) {}

  async findById(
    userId: string,
    accountId: string,
    statementId: string,
  ): Promise<CreditStatement | null> {
    const row = await this.prisma.creditStatement.findFirst({
      where: { id: statementId, accountId, account: { userId } },
    });
    return row ? CreditStatement.fromPersistence(rowToProps(row)) : null;
  }

  async findByIdForUpdateWithTx(
    tx: unknown,
    userId: string,
    accountId: string,
    statementId: string,
  ): Promise<CreditStatement | null> {
    const client = tx as PrismaService;
    const rows = await client.$queryRaw<Row[]>`
      SELECT cs.* FROM "credit-statement" cs
      JOIN "bank-account" ba ON ba."id" = cs."accountId"
      WHERE cs."id" = ${statementId} AND cs."accountId" = ${accountId} AND ba."userId" = ${userId}
      FOR UPDATE OF cs
    `;
    const row = rows[0];
    return row ? CreditStatement.fromPersistence(rowToProps(row)) : null;
  }

  async findOpenForAccount(
    accountId: string,
    currency: string,
    tx?: unknown,
  ): Promise<CreditStatement | null> {
    const client = (tx as PrismaService | undefined) ?? this.prisma;
    const row = await client.creditStatement.findFirst({
      where: { accountId, currency, closedAt: null },
    });
    return row ? CreditStatement.fromPersistence(rowToProps(row)) : null;
  }

  async listOpenForAccount(accountId: string): Promise<CreditStatement[]> {
    const rows = await this.prisma.creditStatement.findMany({
      where: { accountId, closedAt: null },
      orderBy: { currency: "asc" },
    });
    return rows.map((r) => CreditStatement.fromPersistence(rowToProps(r)));
  }

  async listDueScheduled(now: Date): Promise<
    {
      userId: string;
      accountId: string;
      periodStart: Date;
      closedAt: Date;
      dueDate: Date;
    }[]
  > {
    const rows = await this.prisma.creditStatement.findMany({
      where: { closedAt: null, plannedCloseAt: { lte: now }, dueDate: { not: null } },
      select: {
        accountId: true,
        periodStart: true,
        plannedCloseAt: true,
        dueDate: true,
        account: { select: { userId: true } },
      },
      orderBy: { plannedCloseAt: "asc" },
    });
    // The currencies of an account share their dates: one generation per account.
    const byAccount = new Map<string, (typeof rows)[number]>();
    for (const r of rows) if (!byAccount.has(r.accountId)) byAccount.set(r.accountId, r);
    return [...byAccount.values()].map((r) => ({
      userId: r.account.userId,
      accountId: r.accountId,
      periodStart: r.periodStart,
      closedAt: r.plannedCloseAt!,
      dueDate: r.dueDate!,
    }));
  }

  async listForAccount(userId: string, accountId: string): Promise<CreditStatement[]> {
    const rows = await this.prisma.creditStatement.findMany({
      where: { accountId, account: { userId } },
      orderBy: { createdAt: "desc" },
    });
    return rows.map((r) => CreditStatement.fromPersistence(rowToProps(r)));
  }

  findOrCreateOpenForAccount(
    accountId: string,
    fallbackPeriodStart: Date,
    currency: string,
    occurredAt?: Date,
  ): Promise<{ id: string }> {
    return this.findOrCreateOpenForAccountWithTx(
      this.prisma,
      accountId,
      fallbackPeriodStart,
      currency,
      occurredAt,
    );
  }

  async findOrCreateOpenForAccountWithTx(
    tx: unknown,
    accountId: string,
    fallbackPeriodStart: Date,
    currency: string,
    occurredAt?: Date,
  ): Promise<{ id: string }> {
    const client = tx as PrismaService;
    // A statement generated with a close still ahead: the movements dated inside it
    // belong to it until that day comes.
    if (occurredAt) {
      const scheduled = await client.creditStatement.findFirst({
        where: {
          accountId,
          currency,
          paidAt: null,
          transferredAt: null,
          periodStart: { lte: occurredAt },
          closedAt: { gte: occurredAt, gt: new Date() },
        },
        select: { id: true },
      });
      if (scheduled) return scheduled;
    }
    const open = await client.creditStatement.findFirst({
      where: { accountId, currency, closedAt: null },
      select: { id: true },
    });
    if (open) return open;
    // Spec 028 (research R2): the cycle belongs to the ACCOUNT — every currency's
    // period starts where the account last closed, whichever currency that was, so
    // they all reach the same boundary and close on the same day.
    const last = await client.creditStatement.findFirst({
      where: { accountId, closedAt: { not: null } },
      orderBy: { closedAt: "desc" },
      select: { closedAt: true },
    });
    return client.creditStatement.create({
      data: { accountId, currency, periodStart: last?.closedAt ?? fallbackPeriodStart },
      select: { id: true },
    });
  }

  async findOrCreateCarryOverTargetWithTx(
    tx: unknown,
    params: { accountId: string; excludeStatementId: string; periodStart: Date; currency: string },
  ): Promise<{ id: string }> {
    const client = tx as PrismaService;
    const open = await client.creditStatement.findFirst({
      where: {
        accountId: params.accountId,
        currency: params.currency,
        closedAt: null,
        id: { not: params.excludeStatementId },
      },
      select: { id: true },
    });
    if (open) return open;
    return client.creditStatement.create({
      data: {
        accountId: params.accountId,
        currency: params.currency,
        periodStart: params.periodStart,
      },
      select: { id: true },
    });
  }

  async addCarriedOverWithTx(tx: unknown, statementId: string, amount: string): Promise<void> {
    const client = tx as PrismaService;
    await client.creditStatement.update({
      where: { id: statementId },
      data: { carriedOverAmount: { increment: amount } },
    });
  }

  async addPrepaidWithTx(tx: unknown, statementId: string, amount: string): Promise<void> {
    const client = tx as PrismaService;
    await client.creditStatement.update({
      where: { id: statementId },
      data: { prepaidAmount: { increment: amount } },
    });
  }

  async paymentTransactionIdsFromOtherAccounts(
    userId: string,
    accountId: string,
  ): Promise<string[]> {
    const rows = await this.prisma.creditStatement.findMany({
      where: {
        accountId,
        account: { userId },
        paidTransactionId: { not: null },
        NOT: { paidFromAccountId: accountId },
      },
      select: { paidTransactionId: true },
    });
    return rows.map((r) => r.paidTransactionId).filter((id): id is string => id !== null);
  }

  async isPaid(statementId: string): Promise<boolean> {
    const row = await this.prisma.creditStatement.findUnique({
      where: { id: statementId },
      select: { paidAt: true },
    });
    return row?.paidAt != null;
  }

  async save(aggregate: CreditStatement): Promise<void> {
    await this.saveWithTx(this.prisma, aggregate);
  }

  async saveWithTx(tx: unknown, aggregate: CreditStatement): Promise<void> {
    const client = tx as PrismaService;
    const state = aggregate.toPersistenceState();
    await client.creditStatement.update({
      where: { id: state.id },
      data: {
        periodStart: state.periodStart,
        closedAt: state.closedAt,
        dueDate: state.dueDate,
        plannedCloseAt: state.plannedCloseAt ?? null,
        paidAt: state.paidAt,
        // Frozen only once settled — paid OR transferred (spec 028 US3: a transferred period
        // has no `paidAt`, and leaving its total unwritten made it read "0" and undoing the
        // transfer promise "0" back); while unsettled the amount stays live (the sum of the
        // period's transactions plus whatever was carried into it).
        amount: state.paidAt || state.transferredAt ? state.amount : undefined,
        paidAmount: state.paidAmount,
        carriedOverAmount: state.carriedOverAmount,
        // Unlike `amount`, always a real (never derived) figure — written every
        // time, whatever the period's state.
        prepaidAmount: state.prepaidAmount,
        carriedToId: state.carriedToId,
        paidFromAccountId: state.paidFromAccountId,
        paidTransactionId: state.paidTransactionId,
        transferredAt: state.transferredAt,
        transferredAmount: state.transferredAmount,
        transferTransactionId: state.transferTransactionId,
        settlementTransactionId: state.settlementTransactionId,
        transferredToId: state.transferredToId,
        autoPayMode: state.autoPayMode ?? null,
        autoPaid: state.autoPaid ?? false,
        autoPayError: state.autoPayError ?? null,
      },
    });
  }

  sumLinkedTransactions(statementId: string, tx?: unknown): Promise<string> {
    return this.sums.netForStatement(statementId, tx);
  }

  /**
   * Spec 014, FR-011: two disjoint sources composed here, never a remainder of one
   * another — `purchases` is the ordinary linked-expense sum (already excluding a
   * plan's purchase movement, see `EXCLUDE_PLAN_PURCHASES`), `installments` is what
   * the SCHEDULE billed into this period. `transaction`'s own adapter must not query
   * `installment-payment`'s table (Constitution VI); composing the two here, where
   * both ports already live, is what keeps that true.
   */
  async breakdown(
    statementId: string,
    tx?: unknown,
  ): Promise<{ purchases: string; installments: string; installmentCount: number }> {
    const [purchases, billed] = await Promise.all([
      this.sums.netForStatement(statementId, tx),
      this.plans.billedInstallmentsForStatement(statementId, tx),
    ]);
    return { purchases, installments: billed.amount, installmentCount: billed.count };
  }

  async paymentInfoFor(
    transactionIds: string[],
  ): Promise<Map<string, { statementId: string; accountId: string }>> {
    if (transactionIds.length === 0) return new Map();
    const rows = await this.prisma.creditStatement.findMany({
      where: { paidTransactionId: { in: transactionIds } },
      select: { id: true, accountId: true, paidTransactionId: true },
    });
    const result = new Map<string, { statementId: string; accountId: string }>();
    for (const row of rows) {
      // `paidTransactionId` is unique, so this can never overwrite an earlier
      // entry with a different statement.
      if (row.paidTransactionId) {
        result.set(row.paidTransactionId, { statementId: row.id, accountId: row.accountId });
      }
    }
    return result;
  }

  async listUnpaidDue(accountIds: string[], until: Date): Promise<CreditStatement[]> {
    if (accountIds.length === 0) return [];
    const rows = await this.prisma.creditStatement.findMany({
      where: {
        accountId: { in: accountIds },
        closedAt: { not: null },
        paidAt: null,
        transferredAt: null,
        dueDate: { lte: until },
        OR: [{ autoPayMode: null }, { autoPayMode: "INCLUDED" }],
      },
      orderBy: { dueDate: "asc" },
    });
    return rows.map((r) => CreditStatement.fromPersistence(rowToProps(r)));
  }

  async setAutoPayError(statementId: string, code: string): Promise<void> {
    await this.prisma.creditStatement.updateMany({
      where: {
        id: statementId,
        paidAt: null,
        transferredAt: null,
        OR: [{ autoPayMode: null }, { autoPayMode: "INCLUDED" }],
      },
      data: { autoPayError: code },
    });
  }

  async clearAutoPayErrors(accountId: string): Promise<void> {
    await this.prisma.creditStatement.updateMany({
      where: { accountId, autoPayError: { not: null } },
      data: { autoPayError: null },
    });
  }

  async autoPaymentIds(transactionIds: string[]): Promise<Set<string>> {
    if (transactionIds.length === 0) return new Set();
    const rows = await this.prisma.creditStatement.findMany({
      where: {
        autoPaid: true,
        OR: [
          { paidTransactionId: { in: transactionIds } },
          { settlementTransactionId: { in: transactionIds } },
        ],
      },
      select: { paidTransactionId: true, settlementTransactionId: true },
    });
    return new Set(
      rows
        .flatMap((r) => [r.paidTransactionId, r.settlementTransactionId])
        .filter((id): id is string => id !== null),
    );
  }

  async countForUser(userId: string): Promise<number> {
    return this.prisma.creditStatement.count({ where: { account: { userId } } });
  }
  async transferInfoFor(transactionIds: string[]): Promise<Map<string, string>> {
    if (transactionIds.length === 0) return new Map();
    const rows = await this.prisma.creditStatement.findMany({
      where: { transferTransactionId: { in: transactionIds } },
      select: { id: true, transferTransactionId: true },
    });
    const result = new Map<string, string>();
    for (const row of rows) {
      if (row.transferTransactionId) result.set(row.transferTransactionId, row.id);
    }
    return result;
  }

  async carriedOverOwed(accountIds: string[]): Promise<Map<string, string>> {
    if (accountIds.length === 0) return new Map();
    const rows = await this.prisma.creditStatement.groupBy({
      by: ["accountId", "currency"],
      where: {
        accountId: { in: accountIds },
        paidAt: null,
        transferredAt: null,
        carriedOverAmount: { gt: 0 },
      },
      _sum: { carriedOverAmount: true },
    });
    const result = new Map<string, string>();
    for (const row of rows) {
      const sum = row._sum.carriedOverAmount;
      if (sum) result.set(`${row.accountId}:${row.currency}`, sum.toString());
    }
    return result;
  }
}
