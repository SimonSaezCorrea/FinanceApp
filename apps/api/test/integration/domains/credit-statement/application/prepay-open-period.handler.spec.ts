import { PrismaTransactionFieldValueRepository } from "../../../../../src/domains/transaction-field-value/infrastructure/prisma-transaction-field-value.repository";
import { buildCategoryLookup } from "../../../support/repositories";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";

import { PrismaRecurringExpenseRepository } from "../../../../../src/domains/recurring-expense/infrastructure/prisma-recurring-expense.repository";
import { ConfigService } from "@nestjs/config";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { RemoveTransactionCommand } from "../../../../../src/domains/transaction/application/commands/remove-transaction.command";
import { RemoveTransactionHandler } from "../../../../../src/domains/transaction/application/commands/remove-transaction.handler";
import { UpdateTransactionCommand } from "../../../../../src/domains/transaction/application/commands/update-transaction.command";
import { UpdateTransactionHandler } from "../../../../../src/domains/transaction/application/commands/update-transaction.handler";
import { GenerateStatementsCommand } from "../../../../../src/domains/credit-statement/application/commands/generate-statements.command";
import { GenerateStatementsHandler } from "../../../../../src/domains/credit-statement/application/commands/generate-statements.handler";
import { PayCreditStatementCommand } from "../../../../../src/domains/credit-statement/application/commands/pay-credit-statement.command";
import { PayCreditStatementHandler } from "../../../../../src/domains/credit-statement/application/commands/pay-credit-statement.handler";
import { PrepayOpenPeriodCommand } from "../../../../../src/domains/credit-statement/application/commands/prepay-open-period.command";
import { PrepayOpenPeriodHandler } from "../../../../../src/domains/credit-statement/application/commands/prepay-open-period.handler";
import { PaymentExceedsRemainingError } from "../../../../../src/domains/credit-statement/domain/errors";
import { PrismaCardAccountRepository } from "../../../../../src/domains/card-account/infrastructure/prisma-card-account.repository";
import { PrismaAccountCreditLimitRepository } from "../../../../../src/domains/account-credit-limit/infrastructure/prisma-account-credit-limit.repository";
import { PrismaCardLimitRepository } from "../../../../../src/domains/card-limit/infrastructure/prisma-card-limit.repository";
import { PrismaInstallmentPaymentRepository } from "../../../../../src/domains/installment-payment/infrastructure/prisma-installment-payment.repository";
import { PrismaTransactionRepository } from "../../../../../src/domains/transaction/infrastructure/prisma-transaction.repository";
import {
  buildBankAccountRepo,
  buildCreditStatementRepo,
  buildIdempotencyRecordRepo,
  buildInstallmentPlanRepo,
  buildTransactionWriterRepo,
} from "../../../support/repositories";
import { PrismaService } from "../../../../../src/infra/prisma/prisma.service";

describe("PrepayOpenPeriodHandler (integration)", () => {
  const prisma = new PrismaService(new ConfigService());
  const accountRepo = buildBankAccountRepo(prisma);
  const statementRepo = buildCreditStatementRepo(prisma);
  const transactionWriter = buildTransactionWriterRepo(prisma);
  const transactionRepo = new PrismaTransactionRepository(prisma, accountRepo);
  const cardRepo = new PrismaCardAccountRepository(prisma, new PrismaCardLimitRepository(prisma));
  const installmentPaymentLookup = new PrismaInstallmentPaymentRepository(prisma);

  const userId = `u_${randomUUID()}`;
  let creditAccountId: string;
  let fromAccountId: string;
  let statementId: string;

  function prepayHandler() {
    return new PrepayOpenPeriodHandler(
      { publish: vi.fn() } as never,
      buildIdempotencyRecordRepo(prisma),
      accountRepo,
      statementRepo,
      transactionWriter,
      prisma,
      buildCategoryLookup(prisma),
    );
  }

  function updateHandler() {
    return new UpdateTransactionHandler(
      { publish: vi.fn() } as never,
      transactionRepo,
      accountRepo,
      cardRepo,
      new PrismaCardLimitRepository(prisma),
      statementRepo,
      installmentPaymentLookup,
      transactionWriter,
      prisma,
      buildCategoryLookup(prisma),
      new PrismaRecurringExpenseRepository(prisma),
      new PrismaAccountCreditLimitRepository(prisma),
    );
  }

  function removeHandler() {
    return new RemoveTransactionHandler(
      { publish: vi.fn() } as never,
      transactionRepo,
      accountRepo,
      cardRepo,
      new PrismaCardLimitRepository(prisma),
      statementRepo,
      installmentPaymentLookup,
      transactionWriter,
      {} as never,
      prisma,
      new PrismaTransactionFieldValueRepository(prisma),
    );
  }

  beforeAll(async () => {
    await prisma.$connect();
    await prisma.user.create({ data: { id: userId, email: `${userId}@test.local` } });
    const creditAccount = await accountRepo.createWithCards(userId, {
      name: "Visa Crédito",
      type: "CREDIT_CARD",
      status: "ACTIVE",
      currency: "CLP",
      institution: null,
      institutionId: null,
      accountNumber: undefined,
      accountAlias: null,
      initialBalance: "0",
      overdraftLimit: "0",
      balanceCeiling: null,
      creditLimit: "1000000",
      creditUsedInitial: "0",
      billingCycleDay: null,
      paymentMethod: "MANUAL",
      cards: [],
    });
    creditAccountId = creditAccount.id;
    const fromAccount = await accountRepo.createWithCards(userId, {
      name: "Cuenta Corriente",
      type: "CHECKING",
      status: "ACTIVE",
      currency: "CLP",
      institution: null,
      institutionId: null,
      accountNumber: "123",
      accountAlias: null,
      initialBalance: "1000000",
      overdraftLimit: "0",
      balanceCeiling: null,
      creditLimit: "0",
      creditUsedInitial: "0",
      billingCycleDay: null,
      paymentMethod: "MANUAL",
      cards: [],
    });
    fromAccountId = fromAccount.id;
  });

  afterAll(async () => {
    await prisma.transaction.deleteMany({ where: { userId } });
    await prisma.creditStatement.deleteMany({ where: { accountId: creditAccountId } });
    await prisma.bankAccount.deleteMany({ where: { userId } });
    await prisma.user.deleteMany({ where: { id: userId } });
    await prisma.$disconnect();
  });

  it("opens a real gross total on the account's OPEN period (a $200.000 purchase)", async () => {
    const statement = await statementRepo.findOrCreateOpenForAccount(
      creditAccountId,
      new Date(),
      "CLP",
    );
    statementId = statement.id;
    await prisma.transaction.create({
      data: {
        userId,
        bankAccountId: creditAccountId,
        type: "EXPENSE",
        amount: "200000",
        currency: "CLP",
        occurredAt: new Date(),
        creditStatementId: statementId,
      },
    });
    // The raw insert above doesn't move `creditUsed` (that's the handlers' job) —
    // seed it directly to match, same convention `pay-credit-statement.transaction.spec.ts` uses.
    await prisma.bankAccount.update({
      where: { id: creditAccountId },
      data: { creditUsed: "200000" },
    });
  });

  it("US1: creates a real EXPENSE on the source account and lowers creditUsed immediately, without closing the period", async () => {
    const result = await prepayHandler().execute(
      new PrepayOpenPeriodCommand(
        userId,
        creditAccountId,
        statementId,
        fromAccountId,
        "50000",
        randomUUID(),
      ),
    );

    expect(result.status).toBe("OPEN");
    expect(result.prepaidAmount).toBe("50000.0000");
    expect(result.amount).toBe("150000.0000");

    const account = await accountRepo.findById(userId, creditAccountId);
    expect(account?.creditUsed).toBe("150000.0000");

    const [tx] = (await transactionRepo.list(userId, { bankAccountId: fromAccountId })).items;
    expect(tx.amount).toBe("50000.0000");
    expect(tx.snapshot().prepaymentStatementId).toBe(statementId);
    expect(tx.snapshot().prepaymentAccountId).toBe(creditAccountId);
    expect(tx.creditStatementId).toBeNull();
  });

  it("US2: a second prepago accumulates on the same still-OPEN period", async () => {
    const result = await prepayHandler().execute(
      new PrepayOpenPeriodCommand(
        userId,
        creditAccountId,
        statementId,
        fromAccountId,
        "30000",
        randomUUID(),
      ),
    );

    expect(result.status).toBe("OPEN");
    expect(result.prepaidAmount).toBe("80000.0000");
    expect(result.amount).toBe("120000.0000");

    const account = await accountRepo.findById(userId, creditAccountId);
    expect(account?.creditUsed).toBe("120000.0000");
  });

  it("US2: rejects a prepago exceeding what's left, with no side effects", async () => {
    await expect(
      prepayHandler().execute(
        new PrepayOpenPeriodCommand(
          userId,
          creditAccountId,
          statementId,
          fromAccountId,
          "999999",
          randomUUID(),
        ),
      ),
    ).rejects.toThrow(PaymentExceedsRemainingError);

    const account = await accountRepo.findById(userId, creditAccountId);
    expect(account?.creditUsed).toBe("120000.0000"); // unchanged
  });

  it("FR-010: replaying the same Idempotency-Key returns the same result without duplicating the effect", async () => {
    const key = randomUUID();
    const command = new PrepayOpenPeriodCommand(
      userId,
      creditAccountId,
      statementId,
      fromAccountId,
      "10000",
      key,
    );
    const first = await prepayHandler().execute(command);
    const second = await prepayHandler().execute(
      new PrepayOpenPeriodCommand(
        userId,
        creditAccountId,
        statementId,
        fromAccountId,
        "10000",
        key,
      ),
    );

    expect(second).toEqual(first);
    const account = await accountRepo.findById(userId, creditAccountId);
    expect(account?.creditUsed).toBe("110000.0000"); // decremented ONCE, not twice
  });

  it("research.md R8: N concurrent prepagos never let the total exceed what's owed", async () => {
    // 110000 owed right now; five concurrent attempts of 30000 each (150000 total)
    // must accept only as many as fit (3 of them, 90000) and reject the rest.
    const attempts = Array.from({ length: 5 }, () =>
      prepayHandler()
        .execute(
          new PrepayOpenPeriodCommand(
            userId,
            creditAccountId,
            statementId,
            fromAccountId,
            "30000",
            randomUUID(),
          ),
        )
        .then(() => "ok" as const)
        .catch(() => "rejected" as const),
    );
    const outcomes = await Promise.all(attempts);
    const accepted = outcomes.filter((o) => o === "ok").length;
    expect(accepted).toBe(3); // 110000 / 30000 = 3.67 -> 3 fit, 2 rejected

    const account = await accountRepo.findById(userId, creditAccountId);
    expect(account?.creditUsed).toBe("20000.0000"); // 110000 - 3*30000

    const statement = await statementRepo.findById(userId, creditAccountId, statementId);
    expect(statement?.prepaidAmount).toBe("180000.0000"); // 90000 + 3*30000, never more
  });

  it("FR-012: editing a prepago's own movement reconciles creditUsed and prepaidAmount", async () => {
    const [firstPrepay] = (
      await transactionRepo.list(userId, { bankAccountId: fromAccountId })
    ).items
      .filter((t) => t.snapshot().prepaymentStatementId === statementId)
      .sort((a, b) => Number(a.amount) - Number(b.amount)); // the 10000 one

    await updateHandler().execute(
      new UpdateTransactionCommand(userId, firstPrepay.id, { amount: "15000" }),
    );

    const account = await accountRepo.findById(userId, creditAccountId);
    // Was 20000 used; raising this prepago by +5000 frees 5000 more.
    expect(account?.creditUsed).toBe("15000.0000");

    const statement = await statementRepo.findById(userId, creditAccountId, statementId);
    expect(statement?.prepaidAmount).toBe("185000.0000"); // 180000 + 5000
  });

  it("FR-012: deleting a prepago's movement fully reverses it", async () => {
    const [firstPrepay] = (
      await transactionRepo.list(userId, { bankAccountId: fromAccountId })
    ).items
      .filter((t) => t.snapshot().prepaymentStatementId === statementId)
      .sort((a, b) => Number(a.amount) - Number(b.amount)); // the 15000 one now

    await removeHandler().execute(new RemoveTransactionCommand(userId, firstPrepay.id));

    const account = await accountRepo.findById(userId, creditAccountId);
    expect(account?.creditUsed).toBe("30000.0000"); // 15000 + 15000 back

    const statement = await statementRepo.findById(userId, creditAccountId, statementId);
    expect(statement?.prepaidAmount).toBe("170000.0000"); // 185000 - 15000
  });

  // An automatic payment (PAC) charges the open statement in full: the abono is for the next one.
  describe("target NEXT", () => {
    const day = 86_400_000;
    let openId: string;

    const prepayNext = (amount: string) =>
      prepayHandler().execute(
        new PrepayOpenPeriodCommand(
          userId,
          creditAccountId,
          openId,
          fromAccountId,
          amount,
          randomUUID(),
          undefined,
          undefined,
          undefined,
          "NEXT",
        ),
      );
    const creditUsed = async () =>
      Number((await accountRepo.findById(userId, creditAccountId))!.creditUsed);
    const deferredOf = (statementId: string) =>
      prisma.transaction.findMany({
        where: { userId, prepaymentStatementId: statementId, prepaymentDeferred: true },
        orderBy: { amount: "asc" },
      });
    const openStatement = async () =>
      (await statementRepo.findOpenForAccount(creditAccountId, "CLP"))!;

    beforeAll(async () => {
      // Generating needs an active primary credit card.
      await prisma.cardAccount.create({
        data: {
          accountId: creditAccountId,
          name: "Visa",
          userId,
          kind: "CREDIT",
          last4: "1234",
          expiryMonth: 6,
          expiryYear: 2031,
          isPrimary: true,
        },
      });
    });

    beforeEach(async () => {
      await prisma.transaction.deleteMany({ where: { userId } });
      await prisma.creditStatement.deleteMany({ where: { accountId: creditAccountId } });
      const periodStart = new Date(Date.now() - 10 * day);
      openId = (
        await prisma.creditStatement.create({
          data: { accountId: creditAccountId, currency: "CLP", periodStart },
        })
      ).id;
      await prisma.transaction.create({
        data: {
          userId,
          bankAccountId: creditAccountId,
          type: "EXPENSE",
          amount: "397025",
          currency: "CLP",
          occurredAt: new Date(Date.now() - 5 * day),
          creditStatementId: openId,
        },
      });
      await prisma.bankAccount.update({
        where: { id: creditAccountId },
        data: { creditUsed: "397025" },
      });
      await prisma.bankAccount.update({
        where: { id: fromAccountId },
        data: { currentBalance: "1000000" },
      });
    });

    async function generate() {
      const now = Date.now();
      await new GenerateStatementsHandler(
        { publish: vi.fn() } as never,
        accountRepo,
        statementRepo,
        buildInstallmentPlanRepo(prisma),
        transactionWriter,
        prisma,
      ).execute(
        new GenerateStatementsCommand(
          userId,
          creditAccountId,
          new Date(now - 10 * day),
          new Date(now - day),
          new Date(now + 10 * day),
        ),
      );
    }

    async function payOpen(statementId: string) {
      return new PayCreditStatementHandler(
        { publish: vi.fn() } as never,
        buildIdempotencyRecordRepo(prisma),
        accountRepo,
        statementRepo,
        transactionWriter,
        buildInstallmentPlanRepo(prisma),
        prisma,
        buildCategoryLookup(prisma),
      ).execute(
        new PayCreditStatementCommand(
          userId,
          creditAccountId,
          statementId,
          fromAccountId,
          randomUUID(),
        ),
      );
    }

    it("leaves the open period owing everything, but moves the money and the credit", async () => {
      const result = await prepayNext("100000");

      expect(result.amount).toBe("397025.0000");
      expect(result.prepaidAmount).toBe("0.0000");
      expect(await creditUsed()).toBe(297025);
      const from = await accountRepo.findById(userId, fromAccountId);
      expect(Number(from!.currentBalance)).toBe(900000);
      expect(await deferredOf(openId)).toHaveLength(1);
    });

    const incomes = () =>
      prisma.transaction.findMany({
        where: { userId, bankAccountId: creditAccountId, type: "INCOME" },
      });

    it("shows on the card too, without counting twice, and follows edits and deletions", async () => {
      await prepayHandler().execute(
        new PrepayOpenPeriodCommand(
          userId,
          creditAccountId,
          openId,
          fromAccountId,
          "100000",
          randomUUID(),
        ),
      );
      const [income] = await incomes();
      expect(income).toMatchObject({
        description: "Cuenta Corriente",
        settlesStatementId: openId,
        creditStatementId: null,
      });
      expect(Number(income.amount)).toBe(100000);
      expect((await statementRepo.breakdown(openId)).purchases).toBe("397025");
      expect(await creditUsed()).toBe(297025);

      await updateHandler().execute(
        new UpdateTransactionCommand(userId, income.settlementPairId!, { amount: "80000" }),
      );
      expect((await incomes()).map((i) => Number(i.amount))).toEqual([80000]);
      expect(await creditUsed()).toBe(317025);

      // Deleting the card's row undoes the whole prepayment.
      await removeHandler().execute(new RemoveTransactionCommand(userId, income.id));
      expect(await incomes()).toHaveLength(0);
      expect(await prisma.transaction.count({ where: { id: income.settlementPairId! } })).toBe(0);
      expect(await creditUsed()).toBe(397025);
      expect(Number((await openStatement()).prepaidAmount)).toBe(0);
      const from = await accountRepo.findById(userId, fromAccountId);
      expect(Number(from!.currentBalance)).toBe(1000000);
    });

    it("the backfill gives an older prepayment its income once, moving no figure", async () => {
      await prepayNext("100000");
      await prisma.transaction.deleteMany({
        where: { userId, bankAccountId: creditAccountId, type: "INCOME" },
      });
      await prisma.transaction.updateMany({ where: { userId }, data: { settlementPairId: null } });
      const sql = readFileSync(
        "prisma/migrations/20270101230000_domestic_prepayment_settlements/migration.sql",
        "utf8",
      );
      for (let run = 0; run < 2; run++) {
        // The uuid function is temporary: one connection for the whole file.
        await prisma.$transaction(async (tx) => {
          const cut = sql.indexOf("INSERT INTO");
          const end = sql.indexOf('UPDATE "transaction" p');
          await tx.$executeRawUnsafe(sql.slice(0, cut));
          await tx.$executeRawUnsafe(sql.slice(cut, end));
          await tx.$executeRawUnsafe(sql.slice(end));
        });
      }
      const rows = await incomes();
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({ settlesStatementId: openId, prepaymentDeferred: true });
      expect(await creditUsed()).toBe(297025);
      await generate();
      const next = await openStatement();
      expect((await incomes())[0]).toMatchObject({
        settlesStatementId: next.id,
        prepaymentDeferred: false,
      });
    });

    it("joins the next period when the open one is generated, and the full payment still fits", async () => {
      await prepayNext("100000");
      await generate();

      const closed = (await statementRepo.findById(userId, creditAccountId, openId))!;
      expect(Number(closed.prepaidAmount)).toBe(0);
      const next = await openStatement();
      expect(next.id).not.toBe(openId);
      expect(Number(next.prepaidAmount)).toBe(100000);
      expect(next.totalFor("150000")).toBe("50000.0000");
      expect(await deferredOf(openId)).toHaveLength(0);
      const moved = await prisma.transaction.findMany({
        where: { prepaymentStatementId: next.id },
      });
      expect(moved.map((m) => m.prepaymentDeferred)).toEqual([false]);

      // The bank's automatic charge: the whole statement. The card ends with money in favour.
      const paid = await payOpen(openId);
      expect(Number(paid.paidAmount)).toBe(397025);
      expect(await creditUsed()).toBe(-100000);

      // Lowering and deleting it still work although the next period owes nothing yet.
      await updateHandler().execute(
        new UpdateTransactionCommand(userId, moved[0].id, { amount: "60000" }),
      );
      expect(Number((await openStatement()).prepaidAmount)).toBe(60000);
      await removeHandler().execute(new RemoveTransactionCommand(userId, moved[0].id));
      expect(Number((await openStatement()).prepaidAmount)).toBe(0);
      expect(await creditUsed()).toBe(0);
    });

    it("editing or deleting it while it waits only moves the credit", async () => {
      await prepayNext("100000");
      const [tx] = await deferredOf(openId);
      await updateHandler().execute(
        new UpdateTransactionCommand(userId, tx.id, { amount: "150000" }),
      );
      expect(await creditUsed()).toBe(247025);
      expect(Number((await openStatement()).prepaidAmount)).toBe(0);

      await removeHandler().execute(new RemoveTransactionCommand(userId, tx.id));
      expect(await creditUsed()).toBe(397025);
      await generate();
      expect(Number((await openStatement()).prepaidAmount)).toBe(0);
    });

    it("paying the OPEN period in full hands it to a new one", async () => {
      await prepayNext("100000");
      await payOpen(openId);
      const next = await openStatement();
      expect(next.id).not.toBe(openId);
      expect(Number(next.prepaidAmount)).toBe(100000);
    });

    it("refuses more than the card owes, also between simultaneous ones", async () => {
      await expect(prepayNext("397026")).rejects.toThrow(PaymentExceedsRemainingError);
      const outcomes = await Promise.allSettled([1, 2, 3].map(() => prepayNext("150000")));
      expect(outcomes.filter((o) => o.status === "fulfilled")).toHaveLength(2);
      expect(await creditUsed()).toBe(97025);
    });
  });
});
