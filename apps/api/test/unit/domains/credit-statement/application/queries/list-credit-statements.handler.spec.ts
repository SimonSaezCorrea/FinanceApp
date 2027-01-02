import { describe, expect, it, vi } from "vitest";

import { ListCreditStatementsQueryHandler } from "../../../../../../src/domains/credit-statement/application/queries/list-credit-statements.handler";
import { ListCreditStatementsQuery } from "../../../../../../src/domains/credit-statement/application/queries/list-credit-statements.query";
import {
  BankAccount,
  type BankAccountProps,
} from "../../../../../../src/domains/bank-account/domain/bank-account.aggregate";
import {
  CreditStatement,
  type CreditStatementProps,
} from "../../../../../../src/domains/credit-statement/domain/credit-statement.aggregate";
import { AccountNotFoundError } from "../../../../../../src/domains/bank-account/domain/errors";
import type { BankAccountRepositoryPort } from "../../../../../../src/domains/bank-account/domain/ports/bank-account.repository.port";
import type { CreditStatementRepositoryPort } from "../../../../../../src/domains/credit-statement/domain/ports/credit-statement.repository.port";

function accountProps(overrides: Partial<BankAccountProps> = {}): BankAccountProps {
  return {
    id: "acc_1",
    userId: "u1",
    name: "Credit line",
    type: "CREDIT_CARD",
    status: "ACTIVE",
    currency: "CLP",
    institution: null,
    institutionId: null,
    institutionName: null,
    accountNumber: null,
    accountAlias: null,
    initialBalance: "0",
    overdraftLimit: "0",
    balanceCeiling: null,
    currentBalance: "0",
    creditLimit: "100000",
    creditUsedInitial: "0",
    creditUsed: "0",
    billingCycleDay: null,
    billingCycleType: "BUSINESS_DAY",
    paymentMethod: "MANUAL",
    paymentDueDay: null,
    paymentDueCycleType: "BUSINESS_DAY",
    minimumPaymentPercent: null,
    cards: [],
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

function statementProps(overrides: Partial<CreditStatementProps> = {}): CreditStatementProps {
  return {
    id: "st_1",
    accountId: "acc_1",
    periodStart: new Date("2026-01-01"),
    closedAt: null,
    paidAt: null,
    amount: "0",
    paidAmount: "0",
    carriedOverAmount: "0",
    prepaidAmount: "0",
    carriedToId: null,
    paidFromAccountId: null,
    paidTransactionId: null,
    currency: "CLP",
    transferredAt: null,
    transferredAmount: null,
    transferTransactionId: null,
    settlementTransactionId: null,
    transferredToId: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

function fakeAccountRepo(
  overrides: Partial<BankAccountRepositoryPort> = {},
): BankAccountRepositoryPort {
  return {
    createWithCardsWithTx: vi.fn(async () => ({ id: "acc", cardIds: [] })),
    setStatusWithTx: vi.fn(async () => {}),
    findByIdForUpdateWithTx: vi.fn(),
    lockLimitsWithTx: vi.fn(async () => new Map()),
    saveCardRolesWithTx: vi.fn(async () => {}),
    addCardWithTx: vi.fn(async () => "new-card"),
    removeCardWithTx: vi.fn(async () => true),
    countForUser: vi.fn(async () => 0),
    deleteAllForUserWithTx: vi.fn(async () => {}),
    removeWithTx: vi.fn(async () => true),
    findById: vi.fn(),
    listByUser: vi.fn(),
    institutionName: vi.fn(),
    institutionCountry: vi.fn(async () => null),
    countByType: vi.fn(async () => 2),
    createWithCards: vi.fn(),
    save: vi.fn(),
    saveWithTx: vi.fn(),
    remove: vi.fn(),
    addCard: vi.fn(),
    updateCard: vi.fn(),
    removeCard: vi.fn(),
    incrementCreditUsedWithTx: vi.fn(),
    incrementBalanceWithTx: vi.fn(),
    adjustOpeningWithTx: vi.fn(),
    ...overrides,
  };
}

function fakeStatementRepo(
  overrides: Partial<CreditStatementRepositoryPort> = {},
): CreditStatementRepositoryPort {
  return {
    carriedOverOwed: vi.fn(async () => new Map()),
    transferInfoFor: vi.fn(async () => new Map()),
    paymentInfoFor: vi.fn(async () => new Map()),
    listDueScheduled: vi.fn(async () => []),
    listUnpaidDue: vi.fn(async () => []),
    setAutoPayError: vi.fn(),
    clearAutoPayErrors: vi.fn(),
    countForUser: vi.fn(async () => 0),
    paymentTransactionIdsFromOtherAccounts: vi.fn(async () => []),
    findById: vi.fn(),
    findByIdForUpdateWithTx: vi.fn(),
    findOpenForAccount: vi.fn(),
    listOpenForAccount: vi.fn(async () => []),
    findOrCreateOpenForAccount: vi.fn(async () => ({ id: "st_open" })),
    findOrCreateOpenForAccountWithTx: vi.fn(async () => ({ id: "st_open" })),
    findOrCreateCarryOverTargetWithTx: vi.fn(async () => ({ id: "st_next" })),
    addCarriedOverWithTx: vi.fn(),
    addPrepaidWithTx: vi.fn(),
    isPaid: vi.fn(async () => false),
    listForAccount: vi.fn(),
    save: vi.fn(),
    saveWithTx: vi.fn(),
    sumLinkedTransactions: vi.fn(),
    breakdown: vi.fn(async () => ({ purchases: "0", installments: "0", installmentCount: 0 })),
    ...overrides,
  };
}

describe("ListCreditStatementsQueryHandler", () => {
  it("lists an account's statements, live-summing the still-OPEN one's amount", async () => {
    const account = BankAccount.fromPersistence(accountProps());
    const statement = CreditStatement.fromPersistence(statementProps());
    const accountRepo = fakeAccountRepo({ findById: vi.fn(async () => account) });
    const statementRepo = fakeStatementRepo({
      listForAccount: vi.fn(async () => [statement]),
      // Spec 014: the handler builds an unsettled period's total from `breakdown`
      // (purchases + instalments), not from a separate `sumLinkedTransactions` call.
      breakdown: vi.fn(async () => ({
        purchases: "12345",
        installments: "0",
        installmentCount: 0,
      })),
    });
    const handler = new ListCreditStatementsQueryHandler(accountRepo, statementRepo);

    const result = await handler.execute(new ListCreditStatementsQuery("u1", "acc_1"));

    expect(result).toHaveLength(1);
    expect(result[0].status).toBe("OPEN");
    // Normalised to money scale by the shared DTO mapper, like every other
    // amount the API returns.
    expect(result[0].amount).toBe("12345.0000");
  });

  it("throws AccountNotFoundError for a missing account", async () => {
    const accountRepo = fakeAccountRepo({ findById: vi.fn(async () => null) });
    const statementRepo = fakeStatementRepo();
    const handler = new ListCreditStatementsQueryHandler(accountRepo, statementRepo);

    await expect(handler.execute(new ListCreditStatementsQuery("u1", "missing"))).rejects.toThrow(
      AccountNotFoundError,
    );
  });
});
