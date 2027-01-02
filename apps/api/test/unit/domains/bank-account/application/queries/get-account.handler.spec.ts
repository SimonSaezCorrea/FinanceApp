import { describe, expect, it, vi } from "vitest";
import { fakeSavingsEntryRepo, fakeTransactionSumsRepo } from "../../../../support/fake-ports";

import { GetAccountQueryHandler } from "../../../../../../src/domains/bank-account/application/queries/get-account.handler";
import { GetAccountQuery } from "../../../../../../src/domains/bank-account/application/queries/get-account.query";
import {
  BankAccount,
  type BankAccountProps,
} from "../../../../../../src/domains/bank-account/domain/bank-account.aggregate";
import { AccountNotFoundError } from "../../../../../../src/domains/bank-account/domain/errors";
import type { BankAccountRepositoryPort } from "../../../../../../src/domains/bank-account/domain/ports/bank-account.repository.port";
import type { InstallmentPlanRepositoryPort } from "../../../../../../src/domains/installment-plan/domain/ports/installment-plan.repository.port";

function fakePlanRepo(
  overrides: Partial<InstallmentPlanRepositoryPort> = {},
): InstallmentPlanRepositoryPort {
  return {
    countForUser: vi.fn(async () => 0),
    deleteAllForUserWithTx: vi.fn(async () => {}),
    listIdsForAccount: vi.fn(async () => []),
    existsForCard: vi.fn(async () => false),
    list: vi.fn(async () => []),
    findOne: vi.fn(),
    create: vi.fn(),
    createWithTx: vi.fn(),
    listBillableForCards: vi.fn(),
    stampBillableWithTx: vi.fn(),
    unstampDueAfterWithTx: vi.fn(),
    settleForStatementWithTx: vi.fn(),
    unsettleForStatementWithTx: vi.fn(),
    billedInstallmentsForStatement: vi.fn(),
    save: vi.fn(),
    saveScheduleWithTx: vi.fn(),
    savePaymentWithTx: vi.fn(),
    setPaymentPaidAt: vi.fn(),
    remove: vi.fn(),
    removeWithTx: vi.fn(),
    ...overrides,
  };
}

function accountProps(overrides: Partial<BankAccountProps> = {}): BankAccountProps {
  return {
    id: "acc_1",
    userId: "u1",
    name: "Checking",
    type: "CHECKING",
    status: "ACTIVE",
    currency: "CLP",
    institution: null,
    institutionId: null,
    institutionName: null,
    accountNumber: "123",
    accountAlias: null,
    initialBalance: "1000",
    overdraftLimit: "0",
    balanceCeiling: null,
    currentBalance: "1000",
    creditLimit: "0",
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

describe("GetAccountQueryHandler", () => {
  it("returns the account DTO, shaped with a balance series", async () => {
    const account = BankAccount.fromPersistence(accountProps());
    const accountRepo = fakeAccountRepo({ findById: vi.fn(async () => account) });
    const handler = new GetAccountQueryHandler(
      accountRepo,
      fakeTransactionSumsRepo(),
      fakePlanRepo(),
      {
        paymentInfoFor: vi.fn(async () => new Map()),
        carriedOverOwed: vi.fn(async () => new Map()),
        transferInfoFor: vi.fn(async () => new Map()),
        autoPaymentIds: vi.fn(async () => new Set<string>()),
      },
      fakeSavingsEntryRepo(),
    );

    const dto = await handler.execute(new GetAccountQuery("u1", "acc_1"));

    expect(dto.id).toBe("acc_1");
    expect(dto.balanceSeries).toHaveLength(30);
    expect(dto.creditPools).toEqual([]);
  });

  it("throws AccountNotFoundError for a missing account", async () => {
    const accountRepo = fakeAccountRepo({ findById: vi.fn(async () => null) });
    const handler = new GetAccountQueryHandler(
      accountRepo,
      fakeTransactionSumsRepo(),
      fakePlanRepo(),
      {
        paymentInfoFor: vi.fn(async () => new Map()),
        carriedOverOwed: vi.fn(async () => new Map()),
        transferInfoFor: vi.fn(async () => new Map()),
        autoPaymentIds: vi.fn(async () => new Set<string>()),
      },
      fakeSavingsEntryRepo(),
    );

    await expect(handler.execute(new GetAccountQuery("u1", "missing"))).rejects.toThrow(
      AccountNotFoundError,
    );
  });
});
