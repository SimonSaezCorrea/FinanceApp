import { vi } from "vitest";
import type { SupportMessageRepositoryPort } from "../../../src/domains/support-message/domain/ports/support-message.repository.port";
import type { SupportMessageRecord } from "../../../src/domains/support-message/domain/support-message";

import {
  BankAccount,
  type BankAccountProps,
} from "../../../src/domains/bank-account/domain/bank-account.aggregate";
import type { BankAccountRepositoryPort } from "../../../src/domains/bank-account/domain/ports/bank-account.repository.port";
import type { CardAccountRepositoryPort } from "../../../src/domains/card-account/domain/ports/card-account.repository.port";
import type { CategoryLookupPort } from "../../../src/domains/category/domain/ports/category-lookup.port";
import type { CustomFieldRepositoryPort } from "../../../src/domains/custom-field/domain/ports/custom-field.repository.port";
import type { TransactionFieldValueRepositoryPort } from "../../../src/domains/transaction-field-value/domain/ports/transaction-field-value.repository.port";
import type { TransactionScopeLookupPort } from "../../../src/domains/transaction/domain/ports/transaction-scope-lookup.port";
import type {
  ExchangeRateEntry,
  RateCurrency,
} from "../../../src/domains/exchange-rate/domain/exchange-rate.entity";
import type { ExchangeRateRepositoryPort } from "../../../src/domains/exchange-rate/domain/ports/exchange-rate.repository.port";
import type { AccountCreditLimitRepositoryPort } from "../../../src/domains/account-credit-limit/domain/ports/account-credit-limit.repository.port";
import type { CardLimitRepositoryPort } from "../../../src/domains/card-limit/domain/ports/card-limit.repository.port";
import type { CreditStatementRepositoryPort } from "../../../src/domains/credit-statement/domain/ports/credit-statement.repository.port";
import type { InstallmentPaymentLookupPort } from "../../../src/domains/installment-payment/domain/ports/installment-payment-lookup.port";
import { IdempotencyRecord } from "../../../src/domains/idempotency-record/domain/idempotency-record.aggregate";
import type { IdempotencyRecordRepositoryPort } from "../../../src/domains/idempotency-record/domain/ports/idempotency-record.repository.port";
import type { SavingsGoalRepositoryPort } from "../../../src/domains/savings-goal/domain/ports/savings-goal.repository.port";
import type { SavingsEntryRepositoryPort } from "../../../src/domains/savings-entry/domain/ports/savings-entry.repository.port";
import type { TransactionSumsRepositoryPort } from "../../../src/domains/transaction/domain/ports/transaction-sums.repository.port";
import type { TransactionWriterRepositoryPort } from "../../../src/domains/transaction/domain/ports/transaction-writer.repository.port";

/**
 * Fake ports shared by the unit tier. Every table now owns its own port, so a
 * handler under test typically needs two or three of them — defining the full
 * shapes once here keeps each spec to the overrides it actually cares about (and
 * means adding a port method only touches this file, not 20 specs).
 */
export function fakeBankAccountRepo(
  overrides: Partial<BankAccountRepositoryPort> = {},
): BankAccountRepositoryPort {
  return {
    createWithCardsWithTx: vi.fn(async () => ({ id: "acc", cardIds: [] })),
    setStatusWithTx: vi.fn(async () => {}),
    countForUser: vi.fn(async () => 0),
    deleteAllForUserWithTx: vi.fn(async () => {}),
    findById: vi.fn(),
    listByUser: vi.fn(),
    institutionName: vi.fn(),
    institutionCountry: vi.fn(async () => null),
    countByType: vi.fn(async () => 2),
    createWithCards: vi.fn(),
    save: vi.fn(),
    saveWithTx: vi.fn(),
    remove: vi.fn(),
    removeWithTx: vi.fn(async () => true),
    addCard: vi.fn(),
    updateCard: vi.fn(),
    removeCard: vi.fn(),
    incrementCreditUsedWithTx: vi.fn(),
    incrementBalanceWithTx: vi.fn(),
    adjustOpeningWithTx: vi.fn(),
    findByIdForUpdateWithTx: vi.fn(),
    lockLimitsWithTx: vi.fn(async () => new Map()),
    saveCardRolesWithTx: vi.fn(async () => {}),
    addCardWithTx: vi.fn(async () => "new-card"),
    removeCardWithTx: vi.fn(async () => true),
    ...overrides,
  };
}

export function fakeTransactionSumsRepo(
  overrides: Partial<TransactionSumsRepositoryPort> = {},
): TransactionSumsRepositoryPort {
  return {
    sumByTypeForAccount: vi.fn(async () => ({ income: "0", expense: "0" })),
    windowForAccounts: vi.fn(async () => []),
    sumsByCard: vi.fn(async () => []),
    sumsByAccountCurrency: vi.fn(async () => []),
    existsForCard: vi.fn(async () => false),
    netForStatement: vi.fn(async () => "0"),
    netForPeriod: vi.fn(async () => "0"),
    ...overrides,
  };
}

export function fakeTransactionWriterRepo(
  overrides: Partial<TransactionWriterRepositoryPort> = {},
): TransactionWriterRepositoryPort {
  return {
    countForUser: vi.fn(async () => 0),
    deleteAllForUserWithTx: vi.fn(async () => {}),
    createWithTx: vi.fn(),
    relinkToStatementWithTx: vi.fn(),
    sumDeferredPrepaymentsWithTx: vi.fn(async () => "0"),
    moveDeferredPrepaymentsWithTx: vi.fn(),
    updatePrepaymentIncomeWithTx: vi.fn(),
    deletePrepaymentIncomeWithTx: vi.fn(),
    updateAmountWithTx: vi.fn(),
    deleteWithTx: vi.fn(),
    listForInstallmentPlan: vi.fn(async () => []),
    listForAccountDeletion: vi.fn(async () => []),
    deleteManyWithTx: vi.fn(),
    accountIdForTransaction: vi.fn(async () => null),
    amountForTransaction: vi.fn(async () => null),
    createManyWithTx: vi.fn(async () => 0),
    ...overrides,
  };
}

export function fakeSavingsGoalRepo(
  overrides: Partial<SavingsGoalRepositoryPort> = {},
): SavingsGoalRepositoryPort {
  return {
    countForUser: vi.fn(async () => 0),
    deleteAllForUserWithTx: vi.fn(async () => {}),
    list: vi.fn(async () => []),
    findOne: vi.fn(),
    create: vi.fn(),
    createWithTx: vi.fn(),
    save: vi.fn(),
    saveWithTx: vi.fn(),
    findOneForUpdateWithTx: vi.fn(),
    remove: vi.fn(),
    ...overrides,
  };
}

export function fakeSavingsEntryRepo(
  overrides: Partial<SavingsEntryRepositoryPort> = {},
): SavingsEntryRepositoryPort {
  return {
    countForUser: vi.fn(async () => 0),
    deleteAllForUserWithTx: vi.fn(async () => {}),
    list: vi.fn(async () => []),
    findOne: vi.fn(),
    findOneForUpdateWithTx: vi.fn(),
    create: vi.fn(),
    createWithTx: vi.fn(),
    save: vi.fn(),
    saveWithTx: vi.fn(),
    remove: vi.fn(),
    removeWithTx: vi.fn(),
    listIdsForAccount: vi.fn(async () => []),
    removeManyWithTx: vi.fn(),
    countByGoal: vi.fn(async () => 0),
    reassignGoalWithTx: vi.fn(),
    sumsByGoal: vi.fn(async () => new Map()),
    freeSavingsTotal: vi.fn(async () => "0"),
    reservedByAccount: vi.fn(async () => new Map()),
    ...overrides,
  };
}

export function fakeCreditStatementRepo(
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
    findById: vi.fn(),
    findByIdForUpdateWithTx: vi.fn(),
    findOpenForAccount: vi.fn(),
    listOpenForAccount: vi.fn(async () => []),
    listForAccount: vi.fn(async () => []),
    findOrCreateOpenForAccount: vi.fn(async () => ({ id: "st_open" })),
    findOrCreateOpenForAccountWithTx: vi.fn(async () => ({ id: "st_open" })),
    findOrCreateCarryOverTargetWithTx: vi.fn(async () => ({ id: "st_next" })),
    addCarriedOverWithTx: vi.fn(),
    addPrepaidWithTx: vi.fn(),
    isPaid: vi.fn(async () => false),
    paymentTransactionIdsFromOtherAccounts: vi.fn(async () => []),
    save: vi.fn(),
    saveWithTx: vi.fn(),
    sumLinkedTransactions: vi.fn(async () => "0"),
    breakdown: vi.fn(async () => ({ purchases: "0", installments: "0", installmentCount: 0 })),
    ...overrides,
  };
}

export function fakeCardAccountRepo(
  overrides: Partial<CardAccountRepositoryPort> = {},
): CardAccountRepositoryPort {
  return {
    createWithTx: vi.fn(async () => "card"),
    countForUser: vi.fn(async () => 0),
    listByAccounts: vi.fn(async () => []),
    findOnAccount: vi.fn(async () => null),
    existsForUser: vi.fn(async () => true),
    accountIdForCard: vi.fn(async () => null),
    kindForCard: vi.fn(async () => null),
    kindsForUser: vi.fn(async () => new Map()),
    create: vi.fn(),
    update: vi.fn(),
    updateRoleWithTx: vi.fn(async () => {}),
    remove: vi.fn(),
    removeWithTx: vi.fn(async () => true),
    ...overrides,
  };
}

/** The one question `transaction` asks `installment-payment` before letting a
 *  movement be edited or deleted (FR-028a). Defaults to "not linked", the ordinary
 *  case for every movement that has nothing to do with a plan. */
export function fakeInstallmentPaymentLookup(
  overrides: Partial<InstallmentPaymentLookupPort> = {},
): InstallmentPaymentLookupPort {
  return {
    isLinkedToPayment: vi.fn(async () => false),
    ...overrides,
  };
}

/** The account's credit lines in other currencies (spec 039). Defaults to none. */
export function fakeAccountCreditLimitRepo(
  overrides: Partial<AccountCreditLimitRepositoryPort> = {},
): AccountCreditLimitRepositoryPort {
  return {
    listByAccounts: vi.fn(async () => []),
    findForAccountCurrency: vi.fn(async () => null),
    createForAccountWithTx: vi.fn(async () => {}),
    replaceForAccountWithTx: vi.fn(async () => {}),
    ...overrides,
  };
}

export function fakeCardLimitRepo(
  overrides: Partial<CardLimitRepositoryPort> = {},
): CardLimitRepositoryPort {
  return {
    createForCardWithTx: vi.fn(async () => {}),
    listByCards: vi.fn(async () => []),
    findForCardCurrency: vi.fn(async () => null),
    createForCard: vi.fn(),
    replaceForCard: vi.fn(),
    replaceForCardWithTx: vi.fn(async () => {}),
    ...overrides,
  };
}

/**
 * Builds a real `BankAccount` aggregate from the small shape a movement test
 * cares about (type + credit pool + billing day). Specs used to hand the
 * `transaction` repository a plain `AccountContext`; now the account comes from
 * `bank-account`'s own port, which returns the aggregate.
 */
export function accountAggregate(input: {
  id: string;
  type: BankAccountProps["type"];
  creditLimit?: string;
  creditUsed?: string;
  currentBalance?: string;
  billingCycleDay?: number | null;
  billingCycleType?: BankAccountProps["billingCycleType"];
  paymentDueDay?: number | null;
  paymentDueCycleType?: BankAccountProps["paymentDueCycleType"];
  minimumPaymentPercent?: string | null;
  overdraftLimit?: string;
  balanceCeiling?: string | null;
  currency?: string;
  cards?: BankAccountProps["cards"];
  createdAt?: Date;
}): BankAccount {
  return BankAccount.fromPersistence({
    id: input.id,
    userId: "u1",
    name: "Account",
    type: input.type,
    status: "ACTIVE",
    currency: input.currency ?? "CLP",
    institution: null,
    institutionId: null,
    institutionName: null,
    accountNumber: null,
    accountAlias: null,
    initialBalance: input.currentBalance ?? "0",
    overdraftLimit: input.overdraftLimit ?? "0",
    balanceCeiling: input.balanceCeiling ?? null,
    currentBalance: input.currentBalance ?? "0",
    creditLimit: input.creditLimit ?? "0",
    creditUsedInitial: "0",
    creditUsed: input.creditUsed ?? "0",
    billingCycleDay: input.billingCycleDay ?? null,
    billingCycleType: input.billingCycleType ?? "BUSINESS_DAY",
    paymentMethod: "MANUAL",
    paymentDueDay: input.paymentDueDay ?? null,
    paymentDueCycleType: input.paymentDueCycleType ?? "BUSINESS_DAY",
    minimumPaymentPercent: input.minimumPaymentPercent ?? null,
    cards: input.cards ?? [],
    createdAt: input.createdAt ?? new Date("2026-01-01T00:00:00.000Z"),
    updatedAt: new Date("2026-01-01T00:00:00.000Z"),
  });
}

/**
 * Fake `IdempotencyRecordRepositoryPort` backed by a real in-memory map keyed
 * on `(userId, key)` — a genuine second `reserve()` call for the same pair
 * comes back `EXISTS`, exactly like the `@@unique([userId, key])` collision
 * the real adapter relies on. This is what makes a handler under test
 * actually replay on a retry instead of running twice, so a spec does not
 * have to hand-roll that plumbing (see `RegisterDebtPaymentHandler`'s
 * "replays … instead of registering twice" for the pattern).
 *
 * True concurrent-request mutual exclusion is NOT what this proves — that
 * only proves out against a real Postgres unique constraint (see
 * `test/integration/domains/idempotency-record`). This fake is for the
 * sequential replay/collision *decision* logic, which is deterministic.
 */
export function fakeIdempotencyRecordRepo(
  overrides: Partial<IdempotencyRecordRepositoryPort> = {},
): IdempotencyRecordRepositoryPort {
  const rows = new Map<string, ReturnType<IdempotencyRecord["snapshot"]>>();
  let seq = 0;
  const rowKey = (userId: string, key: string) => `${userId}:${key}`;

  return {
    reserve: vi.fn(async (userId, plan) => {
      const k = rowKey(userId, plan.key);
      const existing = rows.get(k);
      if (existing) {
        return { kind: "EXISTS" as const, record: IdempotencyRecord.fromPersistence(existing) };
      }
      const props = { ...plan, id: `ir${++seq}`, userId };
      rows.set(k, props);
      return { kind: "RESERVED" as const, record: IdempotencyRecord.fromPersistence(props) };
    }),
    findByKey: vi.fn(async (userId, key) => {
      const row = rows.get(rowKey(userId, key));
      return row ? IdempotencyRecord.fromPersistence(row) : null;
    }),
    completeWithTx: vi.fn(async (_tx, id, body, status) => {
      for (const [k, row] of rows) {
        if (row.id === id) {
          rows.set(k, { ...row, status: "COMPLETED", responseBody: body, responseStatus: status });
          return;
        }
      }
    }),
    release: vi.fn(async (id) => {
      for (const [k, row] of rows) {
        if (row.id === id) {
          rows.delete(k);
          return;
        }
      }
    }),
    takeOver: vi.fn(async (id, plan) => {
      for (const [k, row] of rows) {
        if (row.id === id) {
          const next = { ...row, ...plan, id: row.id, userId: row.userId };
          rows.set(k, next);
          return IdempotencyRecord.fromPersistence(next);
        }
      }
      throw new Error(`fakeIdempotencyRecordRepo.takeOver: no row with id ${id}`);
    }),
    deleteExpired: vi.fn(async () => 0),
    recentForOperationWithTx: vi.fn(async (_tx, userId, operation, since) => {
      const matching = [...rows.values()].filter(
        (r) => r.userId === userId && r.operation === operation && r.createdAt > since,
      );
      const oldest = matching.reduce<Date | null>(
        (min, r) => (min === null || r.createdAt < min ? r.createdAt : min),
        null,
      );
      return { count: matching.length, oldest };
    }),
    ...overrides,
  };
}

/** Fake `PrismaService`, sufficient for a handler that only calls
 * `$transaction(cb)` to enlist its `*WithTx` calls — `cb` runs immediately
 * against an opaque marker, since the fake repos it is passed to don't
 * inspect it. */
export function fakePrismaTransaction(): {
  $transaction: (cb: (tx: unknown) => unknown) => unknown;
} {
  return { $transaction: (cb) => cb({ __fakeTx: true }) };
}

/**
 * Category catalogue lookup: every id resolves to a selectable `BOTH` category
 * (so a spec that sends any `categoryId` passes validation), and a system code
 * resolves to a readable `system-<CODE>` id. Override per spec to test refusals.
 */
export function fakeCategoryLookup(
  overrides: Partial<CategoryLookupPort> = {},
): CategoryLookupPort {
  return {
    findById: vi.fn(async (_userId: string, id: string) => ({
      id,
      code: "OTHER",
      kind: "BOTH" as const,
      isSystem: false,
    })),
    idForSystemCode: vi.fn(async (code: string) => `system-${code}`),
    ...overrides,
  };
}

/**
 * In-memory `exchange-rate` table keyed on (currency, date), with the same upsert rule as the
 * real adapter (a write never lowers `valueDate`). `rows` is exposed so a spec can assert what
 * ended up stored; `upsert`/`upsertMany` are spies.
 */
export function fakeExchangeRateRepo(
  seed: readonly ExchangeRateEntry[] = [],
  overrides: Partial<ExchangeRateRepositoryPort> = {},
): ExchangeRateRepositoryPort & { rows: Map<string, ExchangeRateEntry> } {
  const rows = new Map<string, ExchangeRateEntry>();
  const key = (e: Pick<ExchangeRateEntry, "currency" | "date">) => `${e.currency}|${e.date}`;
  for (const e of seed) rows.set(key(e), { ...e });
  const put = (e: ExchangeRateEntry) => {
    const current = rows.get(key(e));
    if (current && e.valueDate < current.valueDate) return;
    rows.set(key(e), { ...e });
  };
  const sorted = (currency?: RateCurrency) =>
    [...rows.values()]
      .filter((r) => !currency || r.currency === currency)
      .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  return {
    rows,
    upsert: vi.fn(async (e: ExchangeRateEntry) => put(e)),
    upsertMany: vi.fn(async (entries: readonly ExchangeRateEntry[]) => {
      for (const e of entries) put(e);
    }),
    findLatest: vi.fn(async (currency: RateCurrency) => sorted(currency)[0] ?? null),
    findRange: vi.fn(async (currency: RateCurrency | undefined, from: string, to: string) =>
      sorted(currency).filter((r) => r.date >= from && r.date <= to),
    ),
    lastDate: vi.fn(async (currency: RateCurrency) => sorted(currency)[0]?.date ?? null),
    firstDate: vi.fn(async (currency: RateCurrency) => {
      const rows = sorted(currency);
      return rows[rows.length - 1]?.date ?? null;
    }),
    ...overrides,
  };
}

/** Custom fields (specs/036): by default the person has none. */
export function fakeCustomFieldRepo(
  overrides: Partial<CustomFieldRepositoryPort> = {},
): CustomFieldRepositoryPort {
  return {
    listForUser: vi.fn(async () => []),
    findOwned: vi.fn(async () => null),
    countForUser: vi.fn(async () => 0),
    createWithTx: vi.fn(),
    save: vi.fn(async () => undefined),
    remove: vi.fn(async () => true),
    removeAccountFromScopesWithTx: vi.fn(async () => undefined),
    clearAccountScopesWithTx: vi.fn(async () => undefined),
    ...overrides,
  };
}

/** Custom field values (specs/036): by default no movement holds any. */
export function fakeFieldValueRepo(
  overrides: Partial<TransactionFieldValueRepositoryPort> = {},
): TransactionFieldValueRepositoryPort {
  return {
    listForTransactions: vi.fn(async () => new Map()),
    countByField: vi.fn(async () => new Map()),
    usedOptionIds: vi.fn(async () => new Set<string>()),
    idsMatching: vi.fn(async () => []),
    valuesFor: vi.fn(async () => new Map()),
    upsertManyWithTx: vi.fn(async () => undefined),
    setManyWithTx: vi.fn(async () => undefined),
    deleteManyWithTx: vi.fn(async () => undefined),
    revertIfUnchangedWithTx: vi.fn(async () => ({ restored: 0, kept: 0 })),
    lockForCoverWithTx: vi.fn(async () => new Map()),
    coverWithTx: vi.fn(async () => undefined),
    revertCoverWithTx: vi.fn(async () => 0),
    coveredCount: vi.fn(async () => 0),
    ...overrides,
  };
}

/** What a scope or a filter covers (specs/036): nothing by default. */
export function fakeScopeLookup(
  overrides: Partial<TransactionScopeLookupPort> = {},
): TransactionScopeLookupPort {
  return {
    countInScope: vi.fn(async () => 0),
    idsInScope: vi.fn(async () => []),
    idsForFilter: vi.fn(async () => []),
    factsFor: vi.fn(async () => []),
    ...overrides,
  };
}

/** `trusted-device` (specs/040): remembers nothing unless a test says so. */
export function fakeTrustedDevices(
  overrides: Partial<
    import("../../../src/domains/trusted-device/domain/ports/trusted-device.repository.port").TrustedDeviceRepositoryPort
  > = {},
): import("../../../src/domains/trusted-device/domain/ports/trusted-device.repository.port").TrustedDeviceRepositoryPort {
  return {
    rememberWithTx: vi.fn().mockResolvedValue(undefined),
    findValidByTokenHash: vi.fn().mockResolvedValue(null),
    touch: vi.fn().mockResolvedValue(undefined),
    listForUser: vi.fn().mockResolvedValue([]),
    deleteOwned: vi.fn().mockResolvedValue(true),
    deleteAllForUserWithTx: vi.fn().mockResolvedValue(undefined),
    purgeExpired: vi.fn().mockResolvedValue(0),
    ...overrides,
  };
}

/** `MfaCodeService` (specs/040): sends nothing for real; every code is wrong unless a test says so. */
export function fakeMfaCodes(
  overrides: Partial<
    Record<
      keyof import("../../../src/domains/user/application/mfa-code-service").MfaCodeService,
      unknown
    >
  > = {},
): import("../../../src/domains/user/application/mfa-code-service").MfaCodeService {
  return {
    issueAndSend: vi.fn().mockResolvedValue({ sent: true }),
    issueAndSendOrThrow: vi.fn().mockResolvedValue(undefined),
    verifyWithTx: vi.fn().mockResolvedValue(false),
    revokeWithTx: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  } as never;
}

/** `SessionStepUpPort`: a step-up done `ageMs` ago on the caller's session (`null` = never). */
export function fakeSessionStepUp(
  ageMs: number | null = 0,
): import("../../../src/domains/session/domain/ports/session-step-up.port").SessionStepUpPort {
  return {
    markSteppedUp: vi.fn(),
    consumeWithTx: vi.fn().mockResolvedValue(true),
    steppedUpAt: vi.fn().mockResolvedValue(ageMs === null ? null : new Date(Date.now() - ageMs)),
  };
}

/** In-memory `support-message` table (specs/042): enough for the handlers' decisions. */
export function fakeSupportMessageRepo(
  overrides: Partial<SupportMessageRepositoryPort> = {},
): SupportMessageRepositoryPort & { rows: Map<string, SupportMessageRecord> } {
  const rows = new Map<string, SupportMessageRecord>();
  let seq = 0;
  const help = (r: SupportMessageRecord) => r.type === "SUPPORT" || r.type === "OTHER";
  return {
    rows,
    createWithTx: vi.fn(async (_tx, plan) => {
      const record: SupportMessageRecord = {
        id: `019a0000-0000-7000-8000-${String(++seq).padStart(12, "0")}`,
        userId: plan.userId,
        type: plan.type,
        subject: plan.subject,
        body: plan.body,
        status: "RECEIVED",
        answeredAt: null,
        technical: plan.technical,
        teamNotifiedAt: null,
        notifyAttempts: 0,
        createdAt: new Date(),
      };
      rows.set(record.id, record);
      return record;
    }),
    listForUser: vi.fn(async (userId) =>
      [...rows.values()]
        .filter((r) => r.userId === userId)
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()),
    ),
    findOwned: vi.fn(async (userId, id) => {
      const r = rows.get(id);
      return r && r.userId === userId ? r : null;
    }),
    deleteOwned: vi.fn(async (userId, id) => {
      const r = rows.get(id);
      if (!r || r.userId !== userId) return false;
      rows.delete(id);
      return true;
    }),
    anonymizeOwned: vi.fn(async (userId, id) => {
      const r = rows.get(id);
      if (!r || r.userId !== userId) return false;
      rows.set(id, { ...r, userId: null });
      return true;
    }),
    deleteHelpForUserWithTx: vi.fn(async (_tx, userId) => {
      let n = 0;
      for (const [id, r] of rows) {
        if (r.userId === userId && help(r)) {
          rows.delete(id);
          n++;
        }
      }
      return n;
    }),
    findById: vi.fn(async (id) => rows.get(id) ?? null),
    listPendingNotification: vi.fn(async (before, maxAttempts, limit) =>
      [...rows.values()]
        .filter(
          (r) =>
            r.teamNotifiedAt === null && r.notifyAttempts < maxAttempts && r.createdAt < before,
        )
        .slice(0, limit),
    ),
    markNotified: vi.fn(async (id, at) => {
      const r = rows.get(id);
      if (r) rows.set(id, { ...r, teamNotifiedAt: at });
    }),
    recordNotifyFailure: vi.fn(async (id) => {
      const r = rows.get(id);
      if (r) rows.set(id, { ...r, notifyAttempts: r.notifyAttempts + 1 });
    }),
    purgeAnsweredHelpBefore: vi.fn(async (cutoff) => {
      let n = 0;
      for (const [id, r] of rows) {
        if (help(r) && r.status === "ANSWERED" && r.answeredAt && r.answeredAt < cutoff) {
          rows.delete(id);
          n++;
        }
      }
      return n;
    }),
    ...overrides,
  };
}
