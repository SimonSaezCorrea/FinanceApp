import { describe, expect, it, vi } from "vitest";

import { RemoveTransactionHandler } from "../../../../../../src/domains/transaction/application/commands/remove-transaction.handler";
import { RemoveTransactionCommand } from "../../../../../../src/domains/transaction/application/commands/remove-transaction.command";
import {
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
  fakeCreditStatementRepo,
  fakeInstallmentPaymentLookup,
  fakeTransactionWriterRepo,
  fakeFieldValueRepo,
} from "../../../../support/fake-ports";

function fakeRepo(overrides: Partial<TransactionRepositoryPort> = {}): TransactionRepositoryPort {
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
    removeWithCreditAdjustment: vi.fn().mockResolvedValue(true),
    removeWithTx: vi.fn().mockResolvedValue(true),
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

function txFixture() {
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
  });
}

const creditAccount = () =>
  accountAggregate({ id: "aC", type: "CREDIT_CARD", creditLimit: "3000000", creditUsed: "100000" });

const creditCard: CardProps = {
  id: "cC",
  name: "Card",
  kind: "CREDIT",
  last4: "1234",
  expiryMonth: 12,
  expiryYear: 2030,
  isActive: true,
  isPrimary: true,
  isVirtual: false,
  isAdditional: false,
  cardholderName: null,
  network: null,
  limits: [],
};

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
    account?: BankAccount | null;
    card?: CardProps | null;
    statementPaid?: boolean;
    linkedToInstallment?: boolean;
  } = {},
) {
  return new RemoveTransactionHandler(
    { publish: vi.fn() } as never,
    repo,
    fakeBankAccountRepo({ findById: vi.fn(async () => opts.account ?? null) }),
    fakeCardAccountRepo({ findOnAccount: vi.fn(async () => opts.card ?? null) }),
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
    // Unused unless the movement is a statement's payment (none in this file are).
    {} as never,
    // Unused unless a fixture carries `prepaymentStatementId` (none in this file do).
    {} as never,
    fakeFieldValueRepo(),
  );
}

describe("RemoveTransactionHandler", () => {
  it("throws TransactionNotFoundError when the row is missing", async () => {
    const handler = makeHandler(fakeRepo({ findOne: vi.fn().mockResolvedValue(null) }));
    await expect(
      handler.execute(new RemoveTransactionCommand("u1", "nope")),
    ).rejects.toBeInstanceOf(TransactionNotFoundError);
  });

  it("reverts the transaction's contribution on delete", async () => {
    const removeWithCreditAdjustment = vi.fn().mockResolvedValue(true);
    const handler = makeHandler(
      fakeRepo({ findOne: vi.fn().mockResolvedValue(txFixture()), removeWithCreditAdjustment }),
      { account: creditAccount(), card: creditCard },
    );
    await handler.execute(new RemoveTransactionCommand("u1", "tX"));
    expect(removeWithCreditAdjustment).toHaveBeenCalledWith(
      "u1",
      "tX",
      { accountId: "aC", delta: "-100000.0000" },
      // Nothing to give back: the purchase was charged to the credit line, so it
      // never took cash out of the account in the first place.
      [],
    );
  });

  it("asks before deleting a movement of a paid statement", async () => {
    const removeWithCreditAdjustment = vi.fn();
    const handler = makeHandler(
      fakeRepo({ findOne: vi.fn().mockResolvedValue(txFixture()), removeWithCreditAdjustment }),
      { account: creditAccount(), card: creditCard, statementPaid: true },
    );
    await expect(handler.execute(new RemoveTransactionCommand("u1", "tX"))).rejects.toMatchObject({
      code: "STATEMENT_ANSWER_REQUIRED",
    });
    expect(removeWithCreditAdjustment).not.toHaveBeenCalled();
  });
  // FR-028a: deleting it here would leave the instalment marked paid with nothing
  // behind it. Undoing the instalment deletes this row as part of the same reversal.
  it("refuses to delete a movement that backs an instalment", async () => {
    const removeWithCreditAdjustment = vi.fn();
    const handler = makeHandler(
      fakeRepo({ findOne: vi.fn().mockResolvedValue(txFixture()), removeWithCreditAdjustment }),
      { account: creditAccount(), card: creditCard, linkedToInstallment: true },
    );
    await expect(handler.execute(new RemoveTransactionCommand("u1", "tX"))).rejects.toBeInstanceOf(
      TransactionLinkedToInstallmentError,
    );
    expect(removeWithCreditAdjustment).not.toHaveBeenCalled();
  });

  // Spec 014, FR-024: a plan's PURCHASE movement carries `installmentPlanId` but is
  // never linked via `installmentPayment.transactionId` (that link is for a payment,
  // not a purchase) — so the old lookup alone would miss it. The refusal must fire
  // from the transaction's OWN field, not only from the lookup.
  it("refuses to delete a plan's purchase movement, even when the lookup says unlinked", () => {
    const purchase = Transaction.fromPersistence({
      ...txFixture().snapshot(),
      installmentPlanId: "plan1",
    });
    const removeWithCreditAdjustment = vi.fn();
    const handler = makeHandler(
      fakeRepo({ findOne: vi.fn().mockResolvedValue(purchase), removeWithCreditAdjustment }),
      { account: creditAccount(), card: creditCard, linkedToInstallment: false },
    );
    return expect(handler.execute(new RemoveTransactionCommand("u1", "tX"))).rejects.toBeInstanceOf(
      TransactionLinkedToInstallmentError,
    );
  });
  // Spec 030 (028 R10): see the update spec — a settlement is undone from its statement.
  it("refuses to delete a movement that settles a statement", async () => {
    const removeWithCreditAdjustment = vi.fn();
    const settling = Transaction.fromPersistence({
      ...txFixture().snapshot(),
      settlesStatementId: "st1",
    });
    const handler = makeHandler(
      fakeRepo({ findOne: vi.fn().mockResolvedValue(settling), removeWithCreditAdjustment }),
      { account: creditAccount(), card: creditCard },
    );
    await expect(handler.execute(new RemoveTransactionCommand("u1", "tX"))).rejects.toBeInstanceOf(
      TransactionLinkedToStatementError,
    );
    expect(removeWithCreditAdjustment).not.toHaveBeenCalled();
  });
});
