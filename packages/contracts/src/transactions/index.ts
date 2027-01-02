import { z } from "zod";

import { customFieldValueSchema, customFieldValuesMap } from "../common/custom-field-value";
import { moneyString } from "../common/money";
import { rowId } from "../common/row-id";
import { statementAnswersSchema } from "../common/statement-answer";

export * from "./attachments";
export * from "../common/statement-answer";

/** Transactions domain contracts. Amounts are positive decimal strings; sign is the `type`. */

export const transactionType = z.enum(["INCOME", "EXPENSE"]);
export type TransactionType = z.infer<typeof transactionType>;

export const transactionSchema = z.object({
  id: rowId,
  type: transactionType,
  amount: moneyString,
  currency: z.string(),
  occurredAt: z.string(),
  /** FK into the global category catalogue (`reference.Category`); the web
   * resolves it to a name and icon. */
  categoryId: rowId.nullable(),
  description: z.string().nullable(),
  observation: z.string().nullable(),
  emisor: z.string().nullable(),
  receptor: z.string().nullable(),
  lugar: z.string().nullable(),
  bankAccountId: rowId.nullable(),
  cardId: rowId.nullable(),
  /** An issuer charge on the credit account itself (interest, fee, insurance) —
   * no card made it, and the app never computes it: it is read off the statement. */
  financeCharge: z.boolean(),
  installmentPlanId: rowId.nullable(),
  /**
   * Ties the two rows of a transfer together (EXPENSE on the source account +
   * INCOME on the destination). `null` on ordinary income/expense — the `type`
   * enum deliberately does NOT grow a TRANSFER value, so use `isTransfer`.
   */
  transferGroupId: rowId.nullable(),
  /** The `Debt` this movement pays — set by `register-payment`/`settle`, the same
   * way `installmentPlanId` is set by an instalment payment. */
  debtId: rowId.nullable(),
  /** The `RecurringExpense` this movement was generated for. Set only when a
   * real automatic-generation mechanism writes the row — none exists yet, so
   * today this is only ever set by hand in the seed. */
  recurringExpenseId: rowId.nullable(),
  /** The `SavingsEntry` this movement IS — the real EXPENSE a contribution
   * generates on its source account (1:1). */
  savingsEntryId: rowId.nullable(),
  /** The `SavingsGoal` this movement is the "retirar a cuenta" INCOME for,
   * when the goal was closed with that destination. */
  savingsGoalId: rowId.nullable(),
  /** The billing period this movement SETTLED, when it is that payment —
   * resolved server-side from `CreditStatement.paidTransactionId`'s reverse
   * relation (never stored on the row itself, so it can't drift). Both null
   * for every other movement, contributing purchases included. */
  paidStatementId: rowId.nullable(),
  /** The account whose statement `paidStatementId` names — the credit
   * account being settled, which is generally NOT `bankAccountId` (the
   * account the payment actually left). Lets the UI link straight to
   * `/accounts/:id?tab=billing&statement=:id` without a join of its own. */
  paidStatementAccountId: rowId.nullable(),
  /** The OPEN `CreditStatement` this movement abonó early (spec 019) — a real
   * column on the row (unlike `paidStatementId`, which is derived from a reverse
   * relation), since a period can receive MANY of these, not just one terminal
   * payment. Null for every other movement. */
  prepaymentStatementId: rowId.nullable(),
  /** The CREDIT_CARD account `prepaymentStatementId` belongs to — lets the UI
   * deep-link straight to it, same convention as `paidStatementAccountId`. */
  prepaymentAccountId: rowId.nullable(),
  /** True while this prepayment waits for the statement AFTER `prepaymentStatementId`; false
   * again once that one closes and the movement points at the next. Optional: an older API
   * omits it. */
  prepaymentDeferred: z.boolean().optional(),
  /** Spec 028: the statement in another currency this INCOME settled (paid from
   * another account, or transferred) — lowers its card's own-limit usage, belongs
   * to no period and is read-only. Null for every other movement. */
  settlesStatementId: rowId.nullable(),
  /** The two movements of a prepayment (the EXPENSE on the source account and the INCOME on
   * the card) share this id: deleting either one undoes the prepayment, both rows.
   * Null for every other movement. Optional: an API deployed before it omits the field. */
  settlementPairId: rowId.nullable().optional(),
  /** Spec 028: the statement in another currency whose transfer this charge IS —
   * resolved server-side from `CreditStatement.transferTransactionId`, like
   * `paidStatementId`. Null for every other movement. */
  transferStatementId: rowId.nullable(),
  /** Spec 045: one of the two movements of a statement payment the app recorded by itself. */
  automaticPayment: z.boolean().optional(),
  /** The person's own custom fields this movement holds a value for (specs/036), by
   * field id; a field with no value is absent. Optional: an API deployed before it
   * omits the key. */
  customFields: z.record(rowId, customFieldValueSchema).optional(),
  /** The account's cash balance right after this movement, counting every movement of the account
   * and not only the listed ones. Null with no account or on a credit card account (no cash).
   * Only the list and the single read fill it; optional: an older API omits the key. */
  balanceAfter: moneyString.nullable().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type Transaction = z.infer<typeof transactionSchema>;

/** A movement is a transfer leg when it carries a group id. */
export function isTransfer(t: Pick<Transaction, "transferGroupId">): boolean {
  return t.transferGroupId != null;
}

/**
 * Money moving between the user's own accounts rather than income or spending:
 * a transfer (paying a credit card with one included), a statement payment, a
 * prepayment, or a foreign-currency statement's settlement. Paying the card is
 * not spending — its purchases were counted as spending when they were made.
 * Same set the API drops from `GET /transactions/summary`'s totals.
 */
export function isInternalFlow(
  t: Pick<
    Transaction,
    "transferGroupId" | "paidStatementId" | "prepaymentStatementId" | "settlesStatementId"
  >,
): boolean {
  return (
    t.transferGroupId != null ||
    t.paidStatementId != null ||
    t.prepaymentStatementId != null ||
    t.settlesStatementId != null
  );
}

/**
 * Where a movement came from — derived from the fields already on the row,
 * never stored on its own (so it can't drift from the fields it reads). Used
 * by the Movements detail view to answer "¿de dónde viene esto?" instead of
 * leaving every non-manual movement looking hand-typed.
 */
export type TransactionSource =
  | { kind: "TRANSFER" }
  | { kind: "INSTALLMENT"; installmentPlanId: string }
  | { kind: "INSTALLMENT_INTEREST"; installmentPlanId: string }
  | { kind: "FINANCE_CHARGE" }
  | { kind: "DEBT"; debtId: string }
  | { kind: "RECURRING"; recurringExpenseId: string }
  | { kind: "SAVINGS"; savingsEntryId: string }
  | { kind: "SAVINGS_WITHDRAWAL"; savingsGoalId: string }
  | { kind: "STATEMENT_PAYMENT"; statementId: string; accountId: string }
  | { kind: "CREDIT_CARD_PREPAYMENT"; statementId: string; accountId: string }
  | { kind: "STATEMENT_SETTLEMENT"; statementId: string; accountId: string }
  | { kind: "CURRENCY_TRANSFER"; statementId: string; accountId: string }
  | { kind: "MANUAL" };

export function sourceOf(
  t: Pick<
    Transaction,
    | "transferGroupId"
    | "installmentPlanId"
    | "financeCharge"
    | "debtId"
    | "recurringExpenseId"
    | "savingsEntryId"
    | "savingsGoalId"
    | "paidStatementId"
    | "paidStatementAccountId"
    | "prepaymentStatementId"
    | "prepaymentAccountId"
    | "settlesStatementId"
    | "transferStatementId"
    | "bankAccountId"
  >,
): TransactionSource {
  if (t.transferGroupId !== null) return { kind: "TRANSFER" };
  // Spec 028: both live on the credit card account itself, so that is the account
  // their statement belongs to. Checked before FINANCE_CHARGE: a transfer's charge
  // IS an issuer charge, but naming it as such would hide which statement it came from.
  // The prepago's source EXPENSE (spec 030) sits on ANOTHER account and names the credit
  // account in `prepaymentAccountId`; the settlement INCOME sits on the credit account itself.
  const settledAccountId = t.prepaymentAccountId ?? t.bankAccountId;
  if (t.settlesStatementId !== null && settledAccountId !== null) {
    return {
      kind: "STATEMENT_SETTLEMENT",
      statementId: t.settlesStatementId,
      accountId: settledAccountId,
    };
  }
  if (t.transferStatementId !== null && t.bankAccountId !== null) {
    return {
      kind: "CURRENCY_TRANSFER",
      statementId: t.transferStatementId,
      accountId: t.bankAccountId,
    };
  }
  if (t.installmentPlanId !== null) {
    return t.financeCharge
      ? { kind: "INSTALLMENT_INTEREST", installmentPlanId: t.installmentPlanId }
      : { kind: "INSTALLMENT", installmentPlanId: t.installmentPlanId };
  }
  // An issuer charge that ISN'T tied to a specific plan (interest/fee on the
  // card account itself) — checked after `installmentPlanId` so a plan's own
  // interest keeps reading as INSTALLMENT_INTEREST, not this.
  if (t.financeCharge) return { kind: "FINANCE_CHARGE" };
  if (t.debtId !== null) return { kind: "DEBT", debtId: t.debtId };
  if (t.recurringExpenseId !== null) {
    return { kind: "RECURRING", recurringExpenseId: t.recurringExpenseId };
  }
  if (t.savingsEntryId !== null) return { kind: "SAVINGS", savingsEntryId: t.savingsEntryId };
  if (t.savingsGoalId !== null) {
    return { kind: "SAVINGS_WITHDRAWAL", savingsGoalId: t.savingsGoalId };
  }
  if (t.paidStatementId !== null && t.paidStatementAccountId !== null) {
    return {
      kind: "STATEMENT_PAYMENT",
      statementId: t.paidStatementId,
      accountId: t.paidStatementAccountId,
    };
  }
  if (t.prepaymentStatementId !== null && t.prepaymentAccountId !== null) {
    return {
      kind: "CREDIT_CARD_PREPAYMENT",
      statementId: t.prepaymentStatementId,
      accountId: t.prepaymentAccountId,
    };
  }
  return { kind: "MANUAL" };
}

/** Which leg of the transfer this row is — `null` for an ordinary movement. */
export function transferSide(
  t: Pick<Transaction, "transferGroupId" | "type">,
): "OUT" | "IN" | null {
  if (!isTransfer(t)) return null;
  return t.type === "EXPENSE" ? "OUT" : "IN";
}

/** The plain field shape. Kept apart from the refinements because each `.refine()`
 * wraps the schema in a ZodEffects, and `.partial()` (the PATCH shape) only exists
 * on the object — same split `accounts` uses for its own fields. */
const transactionFieldsSchema = z.object({
  type: transactionType,
  amount: moneyString,
  currency: z.string().trim().length(3).default("USD"),
  occurredAt: z.string().datetime(),
  /** A catalogue category the user may pick for this `type` (never a system
   * one) — enforced server-side (`CATEGORY_NOT_FOUND`/`CATEGORY_NOT_ALLOWED`). */
  categoryId: rowId.optional(),
  description: z.string().trim().max(500).optional(),
  observation: z.string().trim().max(500).optional(),
  emisor: z.string().trim().max(200).optional(),
  receptor: z.string().trim().max(200).optional(),
  lugar: z.string().trim().max(200).optional(),
  // Bank is required for new movements; card rules are enforced server-side
  // (needs the account type and the card's limits: EXPENSE on a credit card
  // account requires a card, cash forbids one, and an INCOME may name one only
  // to pay that credit card's own limit in its currency — e.g. its USD one).
  bankAccountId: rowId,
  cardId: rowId.optional(),
  /** An issuer charge on the credit account itself (interest, annual fee,
   * insurance): no card made it, so the "a credit-line expense needs a card"
   * rule doesn't apply. It still feeds the credit pool. */
  financeCharge: z.boolean().optional(),
  /** The recurring series this movement is a payment of (one of the user's own —
   * `RECURRING_EXPENSE_NOT_FOUND` otherwise). Links it into the series'
   * occurrence history; moves nothing by itself. */
  recurringExpenseId: rowId.optional(),
});

/** Custom field values to write with a new movement (specs/036), by field id. A
 * field left out gets its default when it applies; `null` = no value on purpose. */
export const customFieldValuesInput = customFieldValuesMap(customFieldValueSchema.nullable());

export const createTransactionSchema = transactionFieldsSchema
  .extend({
    customFields: customFieldValuesInput.optional(),
    /** Spec 045: see `statementQuestionSchema`. */
    statementAnswers: statementAnswersSchema.optional(),
  })
  .refine((t) => !t.financeCharge || t.type === "EXPENSE", {
    message: "a finance charge is always an expense",
    path: ["financeCharge"],
  })
  .refine((t) => !t.financeCharge || !t.cardId, {
    message: "a finance charge is applied to the account, not to a card",
    path: ["cardId"],
  });
export type CreateTransaction = z.infer<typeof createTransactionSchema>;

// `.partial()` isn't available on a ZodEffects (refined) schema, so derive the
// update shape from the plain fields.
//
// zod v4's `.partial()` keeps a `.default(...)` active even when the key is
// absent, unlike v3 — left alone, an omitted `currency` on a PATCH would silently
// reset it to "USD" (`patch.currency !== undefined` can't tell that apart from a
// real value). Re-declared without the default here.
export const updateTransactionSchema = transactionFieldsSchema.partial().extend({
  currency: z.string().trim().length(3).optional(),
  /** `null` clears the category; omitted leaves it as it is. */
  categoryId: rowId.nullable().optional(),
  /** `null` unlinks it from its recurring series. */
  recurringExpenseId: rowId.nullable().optional(),
  /** Spec 045: see `statementQuestionSchema`. */
  statementAnswers: statementAnswersSchema.optional(),
});
export type UpdateTransaction = z.infer<typeof updateTransactionSchema>;

/** Body of `DELETE /transactions/:id` — empty unless a statement question was asked. */
export const removeTransactionSchema = z
  .object({ statementAnswers: statementAnswersSchema.optional() })
  .default({});
export type RemoveTransaction = z.infer<typeof removeTransactionSchema>;

/**
 * A transfer between two of the user's own accounts. It is created and edited as
 * a UNIT: the API writes both rows (and moves both balances) atomically, so
 * `createTransactionSchema` above deliberately has no `transferGroupId`.
 * Currencies are each side's own account currency and are never compared —
 * this app performs no FX conversion.
 */
const transferFieldsSchema = z.object({
  fromBankAccountId: rowId,
  toBankAccountId: rowId,
  amountOut: moneyString,
  amountIn: moneyString,
  currencyOut: z.string().trim().length(3),
  currencyIn: z.string().trim().length(3),
  occurredAt: z.string().datetime(),
  description: z.string().trim().max(500).optional(),
  categoryId: rowId.optional(),
  observation: z.string().trim().max(500).optional(),
  emisor: z.string().trim().max(200).optional(),
  receptor: z.string().trim().max(200).optional(),
  lugar: z.string().trim().max(200).optional(),
});

export const createTransferSchema = transferFieldsSchema
  .extend({
    /** Custom field values of each leg (specs/036); see `customFieldValuesInput`. */
    outgoingCustomFields: customFieldValuesInput.optional(),
    incomingCustomFields: customFieldValuesInput.optional(),
  })
  .refine((t) => t.fromBankAccountId !== t.toBankAccountId, {
    message: "a transfer needs two different accounts",
    path: ["toBankAccountId"],
  });
export type CreateTransfer = z.infer<typeof createTransferSchema>;

export const updateTransferSchema = transferFieldsSchema
  .partial()
  .extend({ categoryId: rowId.nullable().optional() })
  .refine(
    (t) => !t.fromBankAccountId || !t.toBankAccountId || t.fromBankAccountId !== t.toBankAccountId,
    {
      message: "a transfer needs two different accounts",
      path: ["toBankAccountId"],
    },
  );
export type UpdateTransfer = z.infer<typeof updateTransferSchema>;

/** Both rows of a transfer, as one unit. Named by role — `in` reads badly in TS. */
export const transferSchema = z.object({
  transferGroupId: rowId,
  /** EXPENSE on the source account. */
  outgoing: transactionSchema,
  /** INCOME on the destination account. */
  incoming: transactionSchema,
  /** Movements this transfer covered through "Transferir pendientes" (specs/036):
   * deleting it gives them back their previous value. Optional: older APIs omit it. */
  coveredCount: z.number().int().nonnegative().optional(),
});
export type Transfer = z.infer<typeof transferSchema>;

export const TRANSACTION_PAGE_SIZE = 20;
const TRANSACTION_MAX_PAGE_SIZE = 100;
/** A request without `limit` gets pages of this size (security run-3: it used to return every
 * movement in one response — 40,000 rows were 30 MB and 321 MB of server memory). A client
 * that wants everything follows `nextCursor`. */
export const TRANSACTION_UNPAGED_MAX = 1000;

/** Optional list filters (query params). */
export const transactionFiltersSchema = z.object({
  type: transactionType.optional(),
  bankAccountId: rowId.optional(),
  cardId: rowId.optional(),
  /** Every movement linked to one billing period — a statement's detail view. */
  creditStatementId: rowId.optional(),
  /** Every movement generated for one recurring series — its detail view's
   * "historial de ocurrencias". */
  recurringExpenseId: rowId.optional(),
  from: z.string().datetime().optional(),
  to: z.string().datetime().optional(),
  /** Exact category. Server-side because the list is paginated — filtering the
   * loaded page in the browser would only ever search the rows already fetched. */
  categoryId: rowId.optional(),
  /** A custom field (specs/036) plus ONE predicate on it: `cfv` an exact value
   * (`true`/`false`, an option id), `cfEmpty` no value (within the field's scope),
   * `cfHasValue` any value,
   * `cfText` text containing, `cfMin`/`cfMax` a number or date range. */
  cf: rowId.optional(),
  cfv: z.string().max(200).optional(),
  cfEmpty: z.enum(["true", "false"]).optional(),
  /** Any value at all (text, number, date fields' "con valor"). */
  cfHasValue: z.enum(["true", "false"]).optional(),
  cfText: z.string().trim().min(1).max(200).optional(),
  cfMin: z.string().max(40).optional(),
  cfMax: z.string().max(40).optional(),
  /** Only the movements a custom field applies to (its scope), whatever their value — what
   * selection mode shows while a bulk action targets that field. Combines with `cf`. */
  inScopeOf: rowId.optional(),
  /**
   * Page size. **Omit to get every match in one response** (no pagination),
   * which is what the aggregate-only consumers rely on (e.g. the dashboard's
   * month view). Views that scroll pass it explicitly.
   */
  limit: z.coerce.number().int().positive().max(TRANSACTION_MAX_PAGE_SIZE).optional(),
  /** Opaque keyset cursor from the previous page's `nextCursor`. */
  cursor: z.string().optional(),
});
export type TransactionFilters = z.infer<typeof transactionFiltersSchema>;

/** `POST /transactions/transfers/cover` ("Transferir pendientes", specs/036): one
 * transfer for the sum of the chosen movements, which then take `value` in the
 * yes/no field `fieldId`. All of them one type and one currency, that of both
 * accounts. */
export const coverTransferSchema = z
  .object({
    fieldId: rowId,
    target: z.union([
      z.object({ ids: z.array(rowId).min(1).max(5000) }),
      z.object({
        filter: transactionFiltersSchema.omit({ limit: true, cursor: true }),
        // Unticked after "todos los del filtro" (optional: an older client sends none).
        exceptIds: z.array(rowId).max(5000).optional(),
      }),
    ]),
    value: z.boolean(),
    fromBankAccountId: rowId,
    toBankAccountId: rowId,
    occurredAt: z.string().datetime().optional(),
    description: z.string().trim().max(500).optional(),
  })
  .refine((t) => t.fromBankAccountId !== t.toBankAccountId, {
    message: "a transfer needs two different accounts",
    path: ["toBankAccountId"],
  });
export type CoverTransfer = z.infer<typeof coverTransferSchema>;
export const coverTransferResponseSchema = z.object({
  transfer: transferSchema,
  covered: z.number().int().nonnegative(),
});
export type CoverTransferResponse = z.infer<typeof coverTransferResponseSchema>;

/**
 * One page of movements. `nextCursor` is `null` on the last page. A request without `limit`
 * gets up to `TRANSACTION_UNPAGED_MAX` rows and a cursor when there are more.
 */
export const transactionPageSchema = z.object({
  items: z.array(transactionSchema),
  nextCursor: z.string().nullable(),
});
export type TransactionPage = z.infer<typeof transactionPageSchema>;

/**
 * Aggregates over the WHOLE filtered set, independent of pagination — the
 * KPI strip, the "N movimientos" count and the category filter's options all
 * have to stay correct no matter how few pages are loaded, so they can't be
 * derived from the rows currently in the browser.
 *
 * `currencyTotals` and `categoryIds` EXCLUDE transfer legs (FR-017): moving money
 * between your own accounts is neither income nor expense. `total` counts them —
 * they are real rows of the filtered set the list shows.
 */
export const transactionSummarySchema = z.object({
  total: z.number().int().nonnegative(),
  currencyTotals: z.array(
    z.object({
      currency: z.string(),
      income: moneyString,
      expense: moneyString,
    }),
  ),
  /** Every category used in the filtered set (transfers excluded) — the category
   * filter's options. */
  categoryIds: z.array(rowId),
});
export type TransactionSummary = z.infer<typeof transactionSummarySchema>;
