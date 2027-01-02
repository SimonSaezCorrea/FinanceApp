import { fakeCategoryLookup } from "../../../../support/fake-ports";
import { describe, expect, it, vi } from "vitest";

import { UpdateTransactionHandler } from "../../../../../../src/domains/transaction/application/commands/update-transaction.handler";
import { UpdateTransactionCommand } from "../../../../../../src/domains/transaction/application/commands/update-transaction.command";
import {
  CardInactiveError,
  TransactionLinkedToInstallmentError,
  TransactionLinkedToStatementError,
  TransactionNotFoundError,
} from "../../../../../../src/domains/transaction/domain/errors";
import { CreditStatement } from "../../../../../../src/domains/credit-statement/domain/credit-statement.aggregate";
import { Transaction } from "../../../../../../src/domains/transaction/domain/transaction.aggregate";
import type { TransactionRepositoryPort } from "../../../../../../src/domains/transaction/domain/ports/transaction.repository.port";
import type { BankAccount } from "../../../../../../src/domains/bank-account/domain/bank-account.aggregate";
import type { CardProps } from "../../../../../../src/domains/card-account/domain/card-account.entity";
import {
  accountAggregate,
  fakeBankAccountRepo,
  fakeCardAccountRepo,
  fakeCardLimitRepo,
  fakeAccountCreditLimitRepo,
  fakeCreditStatementRepo,
  fakeInstallmentPaymentLookup,
  fakePrismaTransaction,
  fakeTransactionWriterRepo,
} from "../../../../support/fake-ports";

function fakeRepo(overrides: Partial<TransactionRepositoryPort> = {}): TransactionRepositoryPort {
  // The handler now writes inside its own transaction (run-3): the tx-scoped write delegates to
  // whatever `saveUpdate` a test passed, so its assertions keep reading the same mock.
  const saveUpdate = overrides.saveUpdate;
  if (saveUpdate && !overrides.saveUpdateWithTx) {
    overrides = {
      ...overrides,
      saveUpdateWithTx: vi.fn((_tx: unknown, ...args: Parameters<typeof saveUpdate>) =>
        saveUpdate(...args),
      ),
    };
  }
  return {
    list: vi.fn(),
    summary: vi.fn(),
    findOne: vi.fn(),
    sumsForCard: vi.fn(async () => ({ income: "0", expense: "0" })),
    sumsForAccountCurrency: vi.fn(async () => ({ income: "0", expense: "0" })),
    saveNew: vi.fn(),
    saveNewWithTx: vi.fn(),
    saveUpdate: vi.fn(),
    saveUpdateWithTx: vi.fn(),
    removeWithCreditAdjustment: vi.fn(),
    removeWithTx: vi.fn(),
    findSettlementPair: vi.fn(async () => null),
    findTransferGroup: vi.fn(async () => null),
    saveTransferPair: vi.fn(),
    saveTransferPairWithTx: vi.fn(),
    updateTransferPair: vi.fn(),
    updateTransferPairWithTx: vi.fn(),
    removeTransferPair: vi.fn(async () => true),
    removeTransferPairWithTx: vi.fn(async () => true),
    ...overrides,
  };
}

function txFixture(overrides: Partial<Parameters<typeof Transaction.fromPersistence>[0]> = {}) {
  return Transaction.fromPersistence({
    id: "tX",
    userId: "u1",
    type: "EXPENSE",
    amount: "100000",
    currency: "CLP",
    occurredAt: new Date("2026-03-01"),
    categoryId: null,
    description: null,
    observation: null,
    emisor: null,
    receptor: null,
    lugar: null,
    bankAccountId: "aC",
    cardId: "cC",
    financeCharge: false,
    installmentPlanId: null,
    transferGroupId: null,
    creditStatementId: "stmt1",
    debtId: null,
    recurringExpenseId: null,
    savingsEntryId: null,
    savingsGoalId: null,
    prepaymentStatementId: null,
    prepaymentAccountId: null,
    settlesStatementId: null,
    createdAt: new Date("2026-03-01"),
    updatedAt: new Date("2026-03-01"),
    ...overrides,
  });
}

const creditAccount = () =>
  accountAggregate({ id: "aC", type: "CREDIT_CARD", creditLimit: "3000000", creditUsed: "100000" });

const card = (kind: CardProps["kind"]): CardProps => ({
  id: "cC",
  name: "Card",
  kind,
  last4: "1234",
  expiryMonth: 12,
  expiryYear: 2030,
  isActive: true,
  isPrimary: kind === "CREDIT",
  isVirtual: false,
  isAdditional: false,
  cardholderName: null,
  network: null,
  limits: [],
});

/** The statement `stmt1`, paid in full: its payment follows whatever changes in it. */
const paidStatement = () =>
  CreditStatement.fromPersistence({
    id: "stmt1",
    accountId: "aC",
    periodStart: new Date("2026-02-01"),
    closedAt: new Date("2026-03-05"),
    paidAt: new Date("2026-03-10"),
    amount: "100000",
    paidAmount: "100000",
    carriedOverAmount: "0",
    prepaidAmount: "0",
    carriedToId: null,
    paidFromAccountId: "aS",
    paidTransactionId: "tPay",
    currency: "CLP",
    transferredAt: null,
    transferredAmount: null,
    transferTransactionId: null,
    settlementTransactionId: "tIn",
    transferredToId: null,
    createdAt: new Date("2026-02-01"),
    updatedAt: new Date("2026-03-10"),
  });

/** Each foreign table is read through its own port now (see fake-ports). */
function makeHandler(
  repo: TransactionRepositoryPort,
  opts: {
    accountById?: (id: string) => BankAccount | null;
    cardByAccount?: (accountId: string) => CardProps | null;
    statementPaid?: boolean;
    linkedToInstallment?: boolean;
  } = {},
) {
  return new UpdateTransactionHandler(
    { publish: vi.fn() } as never,
    repo,
    fakeBankAccountRepo({
      findById: vi.fn(async (_u: string, id: string) => opts.accountById?.(id) ?? null),
    }),
    fakeCardAccountRepo({
      findOnAccount: vi.fn(
        async (_u: string, accountId: string) => opts.cardByAccount?.(accountId) ?? null,
      ),
    }),
    fakeCardLimitRepo(),
    fakeCreditStatementRepo({
      findById: vi.fn(async () => (opts.statementPaid ? paidStatement() : null)),
      findByIdForUpdateWithTx: vi.fn(async () => paidStatement()),
      breakdown: vi.fn(async () => ({
        purchases: "100000",
        installments: "0",
        installmentCount: 0,
      })),
    }),
    fakeInstallmentPaymentLookup({
      isLinkedToPayment: vi.fn(async () => opts.linkedToInstallment ?? false),
    }),
    fakeTransactionWriterRepo(),
    fakePrismaTransaction() as never,
    fakeCategoryLookup(),
    { findOne: vi.fn(async () => null) } as never,
    fakeAccountCreditLimitRepo(),
  );
}

describe("UpdateTransactionHandler", () => {
  it("throws TransactionNotFoundError when the row is missing", async () => {
    const handler = makeHandler(fakeRepo({ findOne: vi.fn().mockResolvedValue(null) }));
    await expect(
      handler.execute(new UpdateTransactionCommand("u1", "nope", { amount: "10" })),
    ).rejects.toBeInstanceOf(TransactionNotFoundError);
  });

  it("nets the old vs. new contribution to the same account on edit", async () => {
    const current = txFixture();
    const saveUpdate = vi.fn().mockImplementation(async (userId, id, patch) =>
      Transaction.fromPersistence({
        ...current.snapshot(),
        amount: patch.amount ?? current.amount,
      }),
    );
    const handler = makeHandler(
      fakeRepo({ findOne: vi.fn().mockResolvedValue(current), saveUpdate }),
      {
        accountById: () => creditAccount(),
        cardByAccount: () => card("CREDIT"),
      },
    );
    await handler.execute(new UpdateTransactionCommand("u1", "tX", { amount: "250000" }));
    expect(saveUpdate).toHaveBeenCalledWith(
      "u1",
      "tX",
      expect.objectContaining({ amount: "250000" }),
      [{ accountId: "aC", delta: "150000.0000" }],
      // Only the pool moves: both sides of the edit are charged to the credit
      // line, so neither takes cash out of the account.
      [],
    );
  });

  it("keeps a card deactivated after the movement was recorded", async () => {
    const current = txFixture();
    const saveUpdate = vi.fn().mockResolvedValue(current);
    const handler = makeHandler(
      fakeRepo({ findOne: vi.fn().mockResolvedValue(current), saveUpdate }),
      {
        accountById: () => creditAccount(),
        cardByAccount: () => ({ ...card("CREDIT"), isActive: false }),
      },
    );
    await handler.execute(new UpdateTransactionCommand("u1", "tX", { amount: "250000" }));
    expect(saveUpdate).toHaveBeenCalled();
  });

  it("refuses moving a movement onto a deactivated card", async () => {
    const current = txFixture({ cardId: "cOther" });
    const saveUpdate = vi.fn();
    const handler = makeHandler(
      fakeRepo({ findOne: vi.fn().mockResolvedValue(current), saveUpdate }),
      {
        accountById: () => creditAccount(),
        cardByAccount: () => ({ ...card("CREDIT"), isActive: false }),
      },
    );
    await expect(
      handler.execute(new UpdateTransactionCommand("u1", "tX", { cardId: "cC" })),
    ).rejects.toBeInstanceOf(CardInactiveError);
    expect(saveUpdate).not.toHaveBeenCalled();
  });

  it("reverts the old contribution and applies the new one on a cross-account move", async () => {
    const current = txFixture();
    const saveUpdate = vi.fn().mockResolvedValue(txFixture({ bankAccountId: "aD" }));
    const otherAccount = accountAggregate({ id: "aD", type: "CHECKING" });
    const handler = makeHandler(
      fakeRepo({ findOne: vi.fn().mockResolvedValue(current), saveUpdate }),
      {
        accountById: (id) => (id === "aC" ? creditAccount() : otherAccount),
        cardByAccount: (accountId) => (accountId === "aC" ? card("CREDIT") : card("DEBIT")),
      },
    );
    await handler.execute(
      new UpdateTransactionCommand("u1", "tX", { bankAccountId: "aD", cardId: undefined }),
    );
    const deltas = saveUpdate.mock.calls[0]![3] as { accountId: string; delta: string }[];
    expect(deltas).toEqual(expect.arrayContaining([{ accountId: "aC", delta: "-100000.0000" }]));
  });

  it("asks before changing a movement of a paid statement, and then leaves creditUsed alone", async () => {
    const current = txFixture();
    const saveUpdate = vi.fn().mockResolvedValue(txFixture({ amount: "250000" }));
    const handler = makeHandler(
      fakeRepo({ findOne: vi.fn().mockResolvedValue(current), saveUpdate }),
      {
        accountById: () => creditAccount(),
        cardByAccount: () => card("CREDIT"),
        statementPaid: true,
      },
    );
    await expect(
      handler.execute(new UpdateTransactionCommand("u1", "tX", { amount: "250000" })),
    ).rejects.toMatchObject({ code: "STATEMENT_ANSWER_REQUIRED" });
    expect(saveUpdate).not.toHaveBeenCalled();

    await handler.execute(
      new UpdateTransactionCommand("u1", "tX", {
        amount: "250000",
        statementAnswers: [{ statementId: "stmt1", include: true, expectedTotal: "250000" }],
      }),
    );
    expect(saveUpdate).toHaveBeenCalledTimes(1);
    const poolDeltas = saveUpdate.mock.calls[0][3] as { delta: string }[];
    expect(poolDeltas.every((d) => Number(d.delta) === 0)).toBe(true);
  });
  // FR-028a: this row's amount IS an instalment's payment. Editing it here would
  // leave the plan's paid total and its carry-over disagreeing with the movement,
  // with nothing to detect the drift.
  it("refuses to edit a movement that backs an instalment", async () => {
    const saveUpdate = vi.fn();
    const handler = makeHandler(
      fakeRepo({ findOne: vi.fn().mockResolvedValue(txFixture()), saveUpdate }),
      { accountById: () => creditAccount(), linkedToInstallment: true },
    );
    await expect(
      handler.execute(new UpdateTransactionCommand("u1", "tX", { amount: "250000" })),
    ).rejects.toBeInstanceOf(TransactionLinkedToInstallmentError);
    expect(saveUpdate).not.toHaveBeenCalled();
  });

  // Spec 014, FR-024: a plan's PURCHASE movement carries `installmentPlanId` but is
  // never linked via `installmentPayment.transactionId` (that link is for a
  // payment, not a purchase) — the old lookup alone would miss it.
  it("refuses to edit a plan's purchase movement, even when the lookup says unlinked", async () => {
    const saveUpdate = vi.fn();
    const handler = makeHandler(
      fakeRepo({
        findOne: vi.fn().mockResolvedValue(txFixture({ installmentPlanId: "plan1" })),
        saveUpdate,
      }),
      { accountById: () => creditAccount(), linkedToInstallment: false },
    );
    await expect(
      handler.execute(new UpdateTransactionCommand("u1", "tX", { amount: "250000" })),
    ).rejects.toBeInstanceOf(TransactionLinkedToInstallmentError);
    expect(saveUpdate).not.toHaveBeenCalled();
  });
  // Spec 030 (028 R10): the INCOME that settles a statement in another currency, and the
  // expense of a prepago of it, are corrected from the statement, never edited in place.
  it("refuses to edit a movement that settles a statement", async () => {
    const saveUpdate = vi.fn();
    const handler = makeHandler(
      fakeRepo({
        findOne: vi.fn().mockResolvedValue(txFixture({ settlesStatementId: "st1" })),
        saveUpdate,
      }),
      { accountById: () => creditAccount() },
    );
    await expect(
      handler.execute(new UpdateTransactionCommand("u1", "tX", { amount: "250000" })),
    ).rejects.toBeInstanceOf(TransactionLinkedToStatementError);
    expect(saveUpdate).not.toHaveBeenCalled();
  });
});
