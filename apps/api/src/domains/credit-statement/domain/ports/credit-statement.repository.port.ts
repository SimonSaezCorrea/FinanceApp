import type { CreditStatement } from "../credit-statement.aggregate";

export const CREDIT_STATEMENT_REPOSITORY = Symbol("CREDIT_STATEMENT_REPOSITORY");

/** Domain-owned port (Adapter, FR-011) — zero Prisma imports. */
export interface CreditStatementRepositoryPort {
  findById(userId: string, accountId: string, statementId: string): Promise<CreditStatement | null>;
  /**
   * Spec 019 (`research.md` R8): same as `findById`, but locks the row
   * (`SELECT ... FOR UPDATE`) inside the caller's own transaction — the read
   * that decides "how much is still owed" for a prepago MUST happen under this
   * lock, or two concurrent prepagos (different idempotency keys, so the
   * idempotency reservation alone doesn't serialize them) could each validate
   * against the same stale remaining amount. Same mechanism `debt`'s
   * `findOneForUpdateWithTx` already uses for the identical class of bug.
   */
  findByIdForUpdateWithTx(
    tx: unknown,
    userId: string,
    accountId: string,
    statementId: string,
  ): Promise<CreditStatement | null>;
  /** The account's currently OPEN period IN THAT CURRENCY (`closedAt: null`), if any.
   * Spec 028: an account keeps one open period per currency. */
  findOpenForAccount(
    accountId: string,
    currency: string,
    tx?: unknown,
  ): Promise<CreditStatement | null>;
  /** Every OPEN period of the account, one per currency (spec 028) — what a cycle
   * close seals, all on the same day. */
  listOpenForAccount(accountId: string): Promise<CreditStatement[]>;
  listForAccount(userId: string, accountId: string): Promise<CreditStatement[]>;
  /** The accounts with an OPEN period whose scheduled close has arrived (`plannedCloseAt
   * <= now`) and that has a due date: what the hourly job generates. One entry per
   * account — its currencies close together. */
  listDueScheduled(now: Date): Promise<
    {
      userId: string;
      accountId: string;
      periodStart: Date;
      closedAt: Date;
      dueDate: Date;
    }[]
  >;
  /** The account's OPEN period, created lazily if none exists — called by the
   * `transaction` domain when a contributing movement is recorded.
   * `fallbackPeriodStart` (the account's own `createdAt`) is only used for the
   * very first period, when no earlier statement has been closed yet; the caller
   * passes it in because this domain must not read the `bank-account` table.
   *
   * `occurredAt` (the movement's own date): a period generated with a close date
   * still in the future keeps receiving the movements dated inside it until that
   * day comes — a statement can be generated before the bank's cut-off. */
  findOrCreateOpenForAccount(
    accountId: string,
    fallbackPeriodStart: Date,
    currency: string,
    occurredAt?: Date,
  ): Promise<{ id: string }>;
  /** Same, inside the caller's transaction — so a period created for an import
   * that then fails is rolled back with it, never left behind open and empty. */
  findOrCreateOpenForAccountWithTx(
    tx: unknown,
    accountId: string,
    fallbackPeriodStart: Date,
    currency: string,
    occurredAt?: Date,
  ): Promise<{ id: string }>;
  /**
   * The period that receives a settled period's shortfall: the account's OPEN
   * one, or a fresh one starting where the settled period closed.
   *
   * `excludeStatementId` is the period being paid — paying an OPEN period closes
   * it, but that `closedAt` is only written later in the same transaction, so
   * without this it would find itself and carry its own leftover onto itself.
   */
  findOrCreateCarryOverTargetWithTx(
    tx: unknown,
    params: { accountId: string; excludeStatementId: string; periodStart: Date; currency: string },
  ): Promise<{ id: string }>;
  /** Adds to a period's `carriedOverAmount` (never overwrites: two periods in a
   * row can each roll their shortfall into the same open one). */
  addCarriedOverWithTx(tx: unknown, statementId: string, amount: string): Promise<void>;
  /** Adds to a period's `prepaidAmount`: the abonos that were waiting for it. */
  addPrepaidWithTx(tx: unknown, statementId: string, amount: string): Promise<void>;
  /** Whether a statement is already PAID — governs the "never touch `creditUsed`
   * again for a movement whose period is settled" edit/delete rule. */
  isPaid(statementId: string): Promise<boolean>;
  /** The movements OTHER accounts made to pay this account's periods — what goes
   * back to them when the account is deleted with its movements. */
  paymentTransactionIdsFromOtherAccounts(userId: string, accountId: string): Promise<string[]>;
  save(aggregate: CreditStatement): Promise<void>;
  saveWithTx(tx: unknown, aggregate: CreditStatement): Promise<void>;
  /** Live sum (Σexpense − Σincome) of every transaction currently linked to
   * this statement — the displayed `amount` while unpaid. */
  sumLinkedTransactions(statementId: string, tx?: unknown): Promise<string>;
  /** What the period is made of (purchases vs installment charges). */
  breakdown(
    statementId: string,
    tx?: unknown,
  ): Promise<{ purchases: string; installments: string; installmentCount: number }>;
  /** Spec 045: the accounts' closed statements still unpaid, due by `until` and not taken out of
   * the automatic payment. Oldest due first. */
  listUnpaidDue(accountIds: string[], until: Date): Promise<CreditStatement[]>;
  /** Why it couldn't be paid automatically — only while it is unpaid and not taken out. */
  setAutoPayError(statementId: string, code: string): Promise<void>;
  /** The configuration changed: what failed with the old one is tried again with the new. */
  clearAutoPayErrors(accountId: string): Promise<void>;
  /** How many rows of this table the user has: what replacing everything from a
   * template (specs/027, REPLACE) would delete, shown before confirming. */
  countForUser(userId: string): Promise<number>;
  /** See `CreditStatementLookupPort.carriedOverOwed` — the same query, on this port for the
   * handlers that already hold it (a card's usage in another currency, `cardLimitUsage`). */
  carriedOverOwed(accountIds: string[]): Promise<Map<string, string>>;
  /** See `CreditStatementLookupPort.paymentInfoFor` — deleting a statement's payment from
   * Movimientos undoes the payment, and editing it is refused. */
  paymentInfoFor(
    transactionIds: string[],
  ): Promise<Map<string, { statementId: string; accountId: string }>>;
  /** See `CreditStatementLookupPort.transferInfoFor`. */
  transferInfoFor(transactionIds: string[]): Promise<Map<string, string>>;
}
