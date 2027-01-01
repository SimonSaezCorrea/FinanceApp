import { describe, expect, it, vi } from "vitest";

import type { debts } from "@finance/contracts";

import { AccountNotFoundError } from "../../../../../../src/domains/bank-account/domain/errors";
import { CreateDebtCommand } from "../../../../../../src/domains/debt/application/commands/create-debt.command";
import { CreateDebtHandler } from "../../../../../../src/domains/debt/application/commands/create-debt.handler";
import { Debt } from "../../../../../../src/domains/debt/domain/debt.aggregate";
import {
  DebtPaymentCurrencyMismatchError,
  DebtPaymentFromCreditAccountError,
} from "../../../../../../src/domains/debt/domain/errors";
import type { DebtRepositoryPort } from "../../../../../../src/domains/debt/domain/ports/debt.repository.port";
import type { PrismaService } from "../../../../../../src/infra/prisma/prisma.service";
import {
  accountAggregate,
  fakeBankAccountRepo,
  fakeCategoryLookup,
  fakeIdempotencyRecordRepo,
  fakePrismaTransaction,
  fakeTransactionWriterRepo,
} from "../../../../support/fake-ports";

function fakeRepo(overrides: Partial<DebtRepositoryPort> = {}): DebtRepositoryPort {
  return {
    countForUser: vi.fn(async () => 0),
    deleteAllForUserWithTx: vi.fn(async () => {}),
    countForAccount: vi.fn(async () => 0),
    clearLastPaymentForAccountWithTx: vi.fn(),
    list: vi.fn(),
    findOne: vi.fn(),
    findOneForUpdateWithTx: vi.fn(),
    create: vi.fn(),
    createWithTx: vi.fn(),
    save: vi.fn(),
    saveWithTx: vi.fn(),
    remove: vi.fn(),
    ...overrides,
  };
}

const input: debts.CreateDebt = {
  direction: "YOU_OWE",
  counterparty: "Acme Corp",
  principal: "1240.5",
  currency: "USD",
  openedAt: "2026-01-01T00:00:00.000Z",
  totalInstallments: 1,
  frequency: "MONTHLY",
  frequencyInterval: 1,
};

function setup(account: ReturnType<typeof accountAggregate> | null = null) {
  const createWithTx = vi.fn(async (_tx: unknown, userId: string, plan) =>
    Debt.fromPersistence({
      id: "d1",
      userId,
      ...plan,
      createdAt: plan.openedAt,
      updatedAt: plan.openedAt,
    }),
  );
  const movement = vi.fn(async () => {});
  const incrementBalanceWithTx = vi.fn(async () => {});
  const handler = new CreateDebtHandler(
    { publish: vi.fn() } as never,
    fakeIdempotencyRecordRepo(),
    fakeRepo({ createWithTx }),
    fakeBankAccountRepo({ findById: vi.fn(async () => account), incrementBalanceWithTx }),
    fakeTransactionWriterRepo({ createWithTx: movement }),
    fakePrismaTransaction() as unknown as PrismaService,
    fakeCategoryLookup(),
  );
  const create = (over: Partial<debts.CreateDebt> = {}) =>
    handler.execute(new CreateDebtCommand("u1", { ...input, ...over }, "test-key-0000000000001"));
  return { create, createWithTx, movement, incrementBalanceWithTx };
}

const checking = (over = {}) =>
  accountAggregate({ id: "acc1", type: "CHECKING", currency: "USD", ...over });

describe("CreateDebtHandler", () => {
  it("creates the debt and moves no money unless asked to", async () => {
    const s = setup(checking());
    const result = await s.create({ paymentAccountId: "acc1" });
    expect(result.id).toBe("d1");
    expect(s.movement).not.toHaveBeenCalled();
    expect(s.incrementBalanceWithTx).not.toHaveBeenCalled();
  });

  it.each([
    ["OWED_TO_YOU", "EXPENSE", -1240.5],
    ["YOU_OWE", "INCOME", 1240.5],
  ] as const)("records a %s loan as an %s", async (direction, type, delta) => {
    const s = setup(checking());
    const result = await s.create({
      direction,
      movementAccountId: "acc1",
    });
    expect(s.movement).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        type,
        amount: "1240.5",
        debtId: "d1",
        bankAccountId: "acc1",
        occurredAt: new Date(input.openedAt),
      }),
    );
    const call = s.incrementBalanceWithTx.mock.calls[0] as unknown as unknown[];
    expect(Number(call[3])).toBe(delta);
    // It is not a payment: nothing for "deshacer abono" to undo.
    expect(result.lastPaymentTransactionId).toBeNull();
    expect(Number(result.paidAmount)).toBe(0);
  });

  it("refuses an account that isn't the caller's", async () => {
    await expect(setup().create({ paymentAccountId: "ghost" })).rejects.toBeInstanceOf(
      AccountNotFoundError,
    );
  });

  it("refuses the movement on an unknown account, in another currency or on a credit card", async () => {
    await expect(setup().create({ movementAccountId: "ghost" })).rejects.toBeInstanceOf(
      AccountNotFoundError,
    );
    const record = { movementAccountId: "acc1" };
    await expect(setup(checking({ currency: "CLP" })).create(record)).rejects.toBeInstanceOf(
      DebtPaymentCurrencyMismatchError,
    );
    await expect(setup(checking({ type: "CREDIT_CARD" })).create(record)).rejects.toBeInstanceOf(
      DebtPaymentFromCreditAccountError,
    );
  });
});
