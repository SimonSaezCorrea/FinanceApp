import { fakeCategoryLookup } from "../../../../support/fake-ports";
import { describe, expect, it, vi } from "vitest";

import type { BankAccountLookupPort } from "../../../../../../src/domains/bank-account/domain/ports/bank-account-lookup.port";
import type { CardAccountRepositoryPort } from "../../../../../../src/domains/card-account/domain/ports/card-account.repository.port";
import { CreateRecurringExpenseHandler } from "../../../../../../src/domains/recurring-expense/application/commands/create-recurring-expense.handler";
import { CreateRecurringExpenseCommand } from "../../../../../../src/domains/recurring-expense/application/commands/create-recurring-expense.command";
import { RecurringExpense } from "../../../../../../src/domains/recurring-expense/domain/recurring-expense.aggregate";
import type { RecurringExpenseRepositoryPort } from "../../../../../../src/domains/recurring-expense/domain/ports/recurring-expense.repository.port";

function fakeRepo(
  overrides: Partial<RecurringExpenseRepositoryPort> = {},
): RecurringExpenseRepositoryPort {
  return {
    countForUser: vi.fn(async () => 0),
    deleteAllForUserWithTx: vi.fn(async () => {}),
    listIdsForAccount: vi.fn(async () => []),
    removeManyWithTx: vi.fn(),
    list: vi.fn(),
    findOne: vi.fn(),
    create: vi.fn(),
    createWithTx: vi.fn(),
    save: vi.fn(),
    remove: vi.fn(),
    listRecording: vi.fn(async () => []),
    claimOccurrenceWithTx: vi.fn(async () => true),
    claimOccurrence: vi.fn(async () => true),
    setAutoRecordError: vi.fn(async () => {}),
    ...overrides,
  };
}

function fakeAccounts(overrides: Partial<BankAccountLookupPort> = {}): BankAccountLookupPort {
  return {
    accountOwned: vi.fn().mockResolvedValue(true),
    ...overrides,
  };
}

function fakeCards(overrides: Partial<CardAccountRepositoryPort> = {}): CardAccountRepositoryPort {
  return {
    createWithTx: vi.fn(async () => "card"),
    countForUser: vi.fn(async () => 0),
    kindsForUser: vi.fn(async () => new Map()),
    updateRoleWithTx: vi.fn(async () => {}),
    removeWithTx: vi.fn(async () => true),
    listByAccounts: vi.fn(),
    findOnAccount: vi.fn(),
    existsForUser: vi.fn().mockResolvedValue(true),
    accountIdForCard: vi.fn(),
    kindForCard: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    remove: vi.fn(),
    ...overrides,
  };
}

describe("CreateRecurringExpenseHandler", () => {
  it("plans the recurring expense and persists it via the repository", async () => {
    const create = vi.fn().mockImplementation(async (userId: string, plan) =>
      RecurringExpense.fromPersistence({
        id: "r1",
        userId,
        ...plan,
        createdAt: plan.anchorDate,
        updatedAt: plan.anchorDate,
      }),
    );
    const repo = fakeRepo({ create });
    const handler = new CreateRecurringExpenseHandler(
      { publish: vi.fn() } as never,
      repo,
      fakeAccounts(),
      fakeCards(),
      fakeCategoryLookup(),
      { findById: vi.fn(async () => null) },
    );

    const result = await handler.execute(
      new CreateRecurringExpenseCommand("u1", {
        label: "Arriendo",
        amount: "520000",
        currency: "CLP",
        frequency: "MONTHLY",
        interval: 1,
        anchorDate: "2026-01-05T00:00:00.000Z",
      }),
    );

    expect(result.id).toBe("r1");
    expect(result.label).toBe("Arriendo");
    expect(typeof result.nextDueAt).toBe("string");
    expect(create).toHaveBeenCalledWith(
      "u1",
      expect.objectContaining({ label: "Arriendo", active: true }),
    );
  });
});
