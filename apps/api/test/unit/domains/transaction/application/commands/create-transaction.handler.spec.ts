import {
  CustomField,
  type CustomFieldProps,
} from "../../../../../../src/domains/custom-field/domain/custom-field.aggregate";
import { CustomFieldNotApplicableError } from "../../../../../../src/domains/custom-field/domain/errors";
import {
  fakeCategoryLookup,
  fakeCustomFieldRepo,
  fakeFieldValueRepo,
} from "../../../../support/fake-ports";
import { describe, expect, it, vi } from "vitest";

import { CreateTransactionCommand } from "../../../../../../src/domains/transaction/application/commands/create-transaction.command";
import { CreateTransactionHandler } from "../../../../../../src/domains/transaction/application/commands/create-transaction.handler";
import {
  AccountNotFoundError,
  CardAccountMismatchError,
  CardLimitExceededError,
  CardRequiredError,
  CardInactiveError,
  CreditPoolCurrencyNotFoundError,
} from "../../../../../../src/domains/transaction/domain/errors";
import type { TransactionRepositoryPort } from "../../../../../../src/domains/transaction/domain/ports/transaction.repository.port";
import { Transaction } from "../../../../../../src/domains/transaction/domain/transaction.aggregate";
import type { BankAccount } from "../../../../../../src/domains/bank-account/domain/bank-account.aggregate";
import type { CardProps } from "../../../../../../src/domains/card-account/domain/card-account.entity";
import {
  accountAggregate,
  fakeBankAccountRepo,
  fakeCardAccountRepo,
  fakeCardLimitRepo,
  fakeAccountCreditLimitRepo,
  fakeCreditStatementRepo,
  fakeIdempotencyRecordRepo,
  fakePrismaTransaction,
} from "../../../../support/fake-ports";
import type { PrismaService } from "../../../../../../src/infra/prisma/prisma.service";

/** Every scenario needs SOME key; only its stability across calls matters
 * elsewhere (see `useIdempotencyKey.test.ts` on the web side). */
function cmd(
  input: ConstructorParameters<typeof CreateTransactionCommand>[1],
): CreateTransactionCommand {
  return new CreateTransactionCommand("u1", input, "test-key-0000000000001");
}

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

const base = { currency: "CLP", occurredAt: "2026-03-01T00:00:00.000Z" } as const;

const TRANSFERIDO = "019a0000-0000-7000-8000-0000000000f1";
const INCOME_ONLY = "019a0000-0000-7000-8000-0000000000f2";
const noScope = { movementKinds: [], restrictAccounts: false, accountIds: [], cardKinds: [] };
const field = (props: Partial<CustomFieldProps> & Pick<CustomFieldProps, "id">) =>
  CustomField.fromPersistence({
    userId: "u1",
    name: props.id,
    nameKey: props.id,
    type: "BOOLEAN",
    options: [],
    scope: noScope,
    defaultValue: null,
    showAsColumn: false,
    sortOrder: 0,
    ...props,
  });
const transferido = () =>
  field({
    id: TRANSFERIDO,
    scope: { ...noScope, movementKinds: ["EXPENSE"], cardKinds: ["CREDIT"] },
    defaultValue: false,
  });
const incomeOnly = () =>
  field({
    id: INCOME_ONLY,
    type: "TEXT",
    scope: { ...noScope, movementKinds: ["INCOME"] },
    defaultValue: "x",
  });

const creditAccount = () =>
  accountAggregate({ id: "aC", type: "CREDIT_CARD", creditLimit: "3000000", creditUsed: "0" });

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

/** The handler now reads the account/card/limit/statement each from its own
 * table's port, so a spec wires the ones its scenario exercises. */
function makeHandler(
  repo: TransactionRepositoryPort,
  opts: {
    account?: BankAccount | null;
    card?: CardProps | null;
    statements?: ReturnType<typeof fakeCreditStatementRepo>;
    /** The card's own limit in the movement's currency (spec 028: its USD one). */
    cardLimit?: { limitAmount: string; usedInitial: string } | null;
    customFields?: ReturnType<typeof fakeCustomFieldRepo>;
    fieldValues?: ReturnType<typeof fakeFieldValueRepo>;
    /** The account's credit line in the movement's (other) currency — spec 039. */
    creditLine?: { limitAmount: string; usedInitial: string } | null;
  } = {},
) {
  const accounts = fakeBankAccountRepo({
    findById: vi.fn(async () => opts.account ?? null),
    // The row locked inside the write's transaction (run-3 hardening): the same account here.
    findByIdForUpdateWithTx: vi.fn(async () => opts.account ?? null),
  });
  const cards = fakeCardAccountRepo({ findOnAccount: vi.fn(async () => opts.card ?? null) });
  const statements =
    opts.statements ??
    fakeCreditStatementRepo({ findOrCreateOpenForAccount: vi.fn(async () => ({ id: "stmt1" })) });
  return new CreateTransactionHandler(
    { publish: vi.fn() } as never,
    fakeIdempotencyRecordRepo(),
    repo,
    accounts,
    cards,
    fakeCardLimitRepo({
      findForCardCurrency: vi.fn(async () => (opts.cardLimit ?? null) as never),
    }),
    statements,
    fakePrismaTransaction() as unknown as PrismaService,
    fakeCategoryLookup(),
    { findOne: vi.fn(async () => null) } as never,
    opts.customFields ?? fakeCustomFieldRepo(),
    opts.fieldValues ?? fakeFieldValueRepo(),
    fakeAccountCreditLimitRepo({
      findForAccountCurrency: vi.fn(async () =>
        opts.creditLine ? { id: "line1", currency: "USD", ...opts.creditLine } : null,
      ),
    }),
    { updateAmountWithTx: vi.fn() } as never,
  );
}

describe("CreateTransactionHandler", () => {
  it("throws AccountNotFoundError when the bank account is not the user's", async () => {
    const handler = makeHandler(fakeRepo(), { account: null });
    await expect(
      handler.execute(
        cmd({
          ...base,
          type: "EXPENSE",
          amount: "1000",
          bankAccountId: "ghost",
          cardId: "cP",
        }),
      ),
    ).rejects.toBeInstanceOf(AccountNotFoundError);
  });

  it("requires a card for a credit-line expense", async () => {
    const handler = makeHandler(fakeRepo(), { account: creditAccount() });
    await expect(
      handler.execute(
        cmd({
          ...base,
          type: "EXPENSE",
          amount: "1000",
          bankAccountId: "aC",
        }),
      ),
    ).rejects.toBeInstanceOf(CardRequiredError);
  });

  it("rejects a card that does not belong to the account", async () => {
    const handler = makeHandler(fakeRepo(), { account: creditAccount(), card: null });
    await expect(
      handler.execute(
        cmd({
          ...base,
          type: "EXPENSE",
          amount: "1000",
          bankAccountId: "aC",
          cardId: "cP",
        }),
      ),
    ).rejects.toBeInstanceOf(CardAccountMismatchError);
  });

  it("rejects a deactivated card before writing", async () => {
    const saveNewWithTx = vi.fn();
    const handler = makeHandler(fakeRepo({ saveNewWithTx }), {
      account: creditAccount(),
      card: { ...creditCard, isActive: false },
    });
    await expect(
      handler.execute(
        cmd({ ...base, type: "EXPENSE", amount: "1000", bankAccountId: "aC", cardId: "cC" }),
      ),
    ).rejects.toBeInstanceOf(CardInactiveError);
    expect(saveNewWithTx).not.toHaveBeenCalled();
  });

  it("allows a credit-line expense within the pool, links the OPEN statement, and persists atomically", async () => {
    const saveNewWithTx = vi.fn().mockImplementation(async (_tx, userId, plan) =>
      Transaction.fromPersistence({
        id: "t1",
        userId,
        ...plan,
        createdAt: new Date(),
        updatedAt: new Date(),
      }),
    );
    const handler = makeHandler(fakeRepo({ saveNewWithTx }), {
      account: creditAccount(),
      card: creditCard,
    });
    const result = await handler.execute(
      cmd({
        ...base,
        type: "EXPENSE",
        amount: "100000",
        bankAccountId: "aC",
        cardId: "cC",
      }),
    );
    expect(result.id).toBe("t1");
    expect(saveNewWithTx).toHaveBeenCalledWith(
      expect.anything(),
      "u1",
      expect.objectContaining({ creditStatementId: "stmt1" }),
      {
        accountId: "aC",
        delta: "100000",
      },
      // The purchase raises the pool and moves NO cash: the money leaves once,
      // when the statement is paid. Charging it here too counted it twice.
      [],
    );
  });

  it("is born with the default of every custom field that applies (specs/036)", async () => {
    const saveNewWithTx = vi.fn().mockImplementation(async (_tx, userId, plan) =>
      Transaction.fromPersistence({
        id: "t1",
        userId,
        ...plan,
        createdAt: new Date(),
        updatedAt: new Date(),
      }),
    );
    const fieldValues = fakeFieldValueRepo();
    const handler = makeHandler(fakeRepo({ saveNewWithTx }), {
      account: creditAccount(),
      card: creditCard,
      customFields: fakeCustomFieldRepo({
        listForUser: vi.fn(async () => [transferido(), incomeOnly()]),
      }),
      fieldValues,
    });
    const result = await handler.execute(
      cmd({ ...base, type: "EXPENSE", amount: "1000", bankAccountId: "aC", cardId: "cC" }),
    );
    expect(result.customFields).toEqual({ [TRANSFERIDO]: false });
    expect(fieldValues.upsertManyWithTx).toHaveBeenCalledWith(expect.anything(), "u1", [
      { customFieldId: TRANSFERIDO, type: "BOOLEAN", value: false, transactionId: "t1" },
    ]);
  });

  it("refuses a custom field value for a field that doesn't apply, before writing", async () => {
    const saveNewWithTx = vi.fn();
    const handler = makeHandler(fakeRepo({ saveNewWithTx }), {
      account: creditAccount(),
      card: creditCard,
      customFields: fakeCustomFieldRepo({ listForUser: vi.fn(async () => [incomeOnly()]) }),
    });
    await expect(
      handler.execute(
        cmd({
          ...base,
          type: "EXPENSE",
          amount: "1000",
          bankAccountId: "aC",
          cardId: "cC",
          customFields: { [INCOME_ONLY]: "x" },
        }),
      ),
    ).rejects.toBeInstanceOf(CustomFieldNotApplicableError);
    expect(saveNewWithTx).not.toHaveBeenCalled();
  });

  it("rejects a credit-line expense that exceeds the persisted pool", async () => {
    const account = accountAggregate({
      id: "aC",
      type: "CREDIT_CARD",
      creditLimit: "3000000",
      creditUsed: "2950000",
    });
    const handler = makeHandler(fakeRepo(), { account, card: creditCard });
    await expect(
      handler.execute(
        cmd({
          ...base,
          type: "EXPENSE",
          amount: "100000",
          bankAccountId: "aC",
          cardId: "cC",
        }),
      ),
    ).rejects.toBeInstanceOf(CardLimitExceededError);
  });

  it("does not create/link a statement for a non-pool movement", async () => {
    const saveNewWithTx = vi.fn().mockImplementation(async (_tx, userId, plan) =>
      Transaction.fromPersistence({
        id: "t1",
        userId,
        ...plan,
        createdAt: new Date(),
        updatedAt: new Date(),
      }),
    );
    const statements = fakeCreditStatementRepo();
    const handler = makeHandler(fakeRepo({ saveNewWithTx }), {
      account: accountAggregate({ id: "a1", type: "CASH" }),
      statements,
    });
    await handler.execute(
      cmd({
        ...base,
        type: "EXPENSE",
        amount: "1000",
        bankAccountId: "a1",
      }),
    );
    expect(statements.findOrCreateOpenForAccount).not.toHaveBeenCalled();
    expect(saveNewWithTx).toHaveBeenCalledWith(
      expect.anything(),
      "u1",
      expect.objectContaining({ creditStatementId: null }),
      null,
      [{ accountId: "a1", delta: "-1000.0000" }],
    );
  });

  describe("foreign-currency movements on a credit card account (spec 028, 039)", () => {
    // Spec 039: the USD credit is the ACCOUNT's, not the card's.
    const usdLine = { limitAmount: "100", usedInitial: "0" };
    const saving = () =>
      vi.fn().mockImplementation(async (_tx, userId, plan) =>
        Transaction.fromPersistence({
          id: "t1",
          userId,
          ...plan,
          createdAt: new Date(),
          updatedAt: new Date(),
        }),
      );

    it("links a USD charge to the OPEN USD period and leaves the CLP pool alone", async () => {
      const saveNewWithTx = saving();
      const statements = fakeCreditStatementRepo({
        findOrCreateOpenForAccount: vi.fn(async () => ({ id: "stmt-usd" })),
      });
      const handler = makeHandler(fakeRepo({ saveNewWithTx }), {
        account: creditAccount(),
        card: creditCard,
        statements,
        creditLine: usdLine,
      });
      await handler.execute(
        cmd({
          ...base,
          currency: "USD",
          type: "EXPENSE",
          amount: "9.06",
          bankAccountId: "aC",
          cardId: "cC",
        }),
      );
      expect(statements.findOrCreateOpenForAccount).toHaveBeenCalledWith(
        "aC",
        expect.any(Date),
        "USD",
        expect.any(Date),
      );
      expect(saveNewWithTx).toHaveBeenCalledWith(
        expect.anything(),
        "u1",
        expect.objectContaining({ creditStatementId: "stmt-usd", currency: "USD" }),
        null,
        [],
      );
    });

    it("refuses a USD charge when the account has no USD credit", async () => {
      const saveNewWithTx = saving();
      const handler = makeHandler(fakeRepo({ saveNewWithTx }), {
        account: creditAccount(),
        card: creditCard,
      });
      await expect(
        handler.execute(
          cmd({
            ...base,
            currency: "USD",
            type: "EXPENSE",
            amount: "9.06",
            bankAccountId: "aC",
            cardId: "cC",
          }),
        ),
      ).rejects.toBeInstanceOf(CreditPoolCurrencyNotFoundError);
      expect(saveNewWithTx).not.toHaveBeenCalled();
    });

    it("a manual USD income with the card (a refund) also belongs to the USD period", async () => {
      const saveNewWithTx = saving();
      const statements = fakeCreditStatementRepo({
        findOrCreateOpenForAccount: vi.fn(async () => ({ id: "stmt-usd" })),
      });
      const handler = makeHandler(fakeRepo({ saveNewWithTx }), {
        account: creditAccount(),
        card: creditCard,
        statements,
        creditLine: usdLine,
      });
      await handler.execute(
        cmd({
          ...base,
          currency: "USD",
          type: "INCOME",
          amount: "12.29",
          bankAccountId: "aC",
          cardId: "cC",
        }),
      );
      expect(statements.findOrCreateOpenForAccount).toHaveBeenCalledWith(
        "aC",
        expect.any(Date),
        "USD",
        expect.any(Date),
      );
      expect(saveNewWithTx).toHaveBeenCalledWith(
        expect.anything(),
        "u1",
        expect.objectContaining({ creditStatementId: "stmt-usd" }),
        null,
        [],
      );
    });

    it("an account-currency charge still links to the CLP period", async () => {
      const statements = fakeCreditStatementRepo({
        findOrCreateOpenForAccount: vi.fn(async () => ({ id: "stmt-clp" })),
      });
      const handler = makeHandler(fakeRepo({ saveNewWithTx: saving() }), {
        account: creditAccount(),
        card: creditCard,
        statements,
      });
      await handler.execute(
        cmd({ ...base, type: "EXPENSE", amount: "1000", bankAccountId: "aC", cardId: "cC" }),
      );
      expect(statements.findOrCreateOpenForAccount).toHaveBeenCalledWith(
        "aC",
        expect.any(Date),
        "CLP",
        expect.any(Date),
      );
    });
  });
});
