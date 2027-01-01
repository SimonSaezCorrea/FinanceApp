import { z } from "zod";

import { moneyString } from "../common/money";
import { rowId } from "../common/row-id";
import { installmentFrequency } from "../installments";

/** Debts domain contracts (Debt). Money as decimal strings. */

export const debtDirection = z.enum(["OWED_TO_YOU", "YOU_OWE"]);
export type DebtDirection = z.infer<typeof debtDirection>;

export const debtSchema = z.object({
  id: rowId,
  direction: debtDirection,
  counterparty: z.string(),
  principal: moneyString,
  currency: z.string(),
  openedAt: z.string(),
  dueAt: z.string().nullable(),
  interestApr: moneyString.nullable(),
  /** Short label for the debt — what every list/detail view displays as its
   * name. */
  title: z.string().nullable(),
  /** Free-text notes/observación, separate from `title` — same pairing a
   * movement's own description + observación already has. */
  notes: z.string().nullable(),
  settledAt: z.string().nullable(),
  totalInstallments: z.number().int().min(1),
  paidInstallments: z.number().int().min(0),
  installmentAmount: moneyString.nullable(),
  frequency: installmentFrequency,
  frequencyInterval: z.number().int().positive(),
  /** The bank account this debt is associated with — the default account
   * `register-payment`/`settle`'s own `accountId` body field suggests; the
   * caller may pick a different one at payment time. */
  paymentAccountId: rowId.nullable(),
  /** What `register-payment`/`settle` most recently did to a real account —
   * null on a debt with no payment yet (or one paid before this existed).
   * `undoPayment`/`unsettle` reverse exactly this movement when it is set. */
  lastPaymentTransactionId: rowId.nullable(),
  lastPaymentAccountId: rowId.nullable(),
  lastPaymentAmount: moneyString.nullable(),
  /** What has actually been paid so far, in the debt's currency. Payments may
   * be for any amount, so what is still owed is the total of the instalments
   * less this — a short payment leaves the rest pending. */
  paidAmount: moneyString,
  /** Set when the debt was given up on ("no se pagará"): what was still
   * pending no longer counts as owed, and no payment is accepted until
   * `POST /debts/:id/reinstate`. */
  writtenOffAt: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type Debt = z.infer<typeof debtSchema>;

/** Body for `POST /debts/:id/register-payment` and `/settle` — both move
 * real money (INCOME on an `OWED_TO_YOU` debt, EXPENSE on `YOU_OWE`) out of
 * or into a real account, so both require one. `amount` (register-payment
 * only) is what actually arrived or left: omitted, the rest of the current
 * instalment; less than that leaves the difference pending, more eats into the
 * next instalments, never past what is still owed
 * (`DEBT_PAYMENT_EXCEEDS_PENDING`). `settle` always moves everything pending. */
export const payDebtSchema = z.object({
  accountId: rowId,
  paidAt: z.string().datetime().optional(),
  amount: moneyString.optional(),
});
export type PayDebt = z.infer<typeof payDebtSchema>;

export const createDebtSchema = z.object({
  direction: debtDirection,
  counterparty: z.string().trim().min(1).max(160),
  principal: moneyString,
  currency: z.string().trim().length(3).default("USD"),
  openedAt: z.string().datetime(),
  dueAt: z.string().datetime().optional(),
  interestApr: moneyString.optional(),
  title: z.string().trim().max(160).optional(),
  notes: z.string().trim().max(500).optional(),
  totalInstallments: z.number().int().min(1).default(1),
  installmentAmount: moneyString.optional(),
  frequency: installmentFrequency.default("MONTHLY"),
  frequencyInterval: z.number().int().min(1).max(999).default(1),
  paymentAccountId: rowId.nullable().optional(),
  /** Also record the money changing hands when the debt was contracted, on this account (same
   * currency, not a credit card account; it need not be `paymentAccountId`) and dated `openedAt`:
   * an EXPENSE when you lent it (`OWED_TO_YOU`), an INCOME when you received it (`YOU_OWE`).
   * Moves that account's balance, so it needs an `Idempotency-Key`. */
  movementAccountId: rowId.optional(),
});
export type CreateDebt = z.infer<typeof createDebtSchema>;

// zod v4's `.partial()` keeps a `.default(...)` active even when the key is
// absent, unlike v3 — left alone, an omitted field on a PATCH would silently
// reset currency/totalInstallments/frequency/frequencyInterval to their
// create-time defaults. Re-declared without defaults here.
export const updateDebtSchema = createDebtSchema
  .omit({ movementAccountId: true })
  .partial()
  .extend({
    /** `null` removes the due date (a debt need not have one). */
    dueAt: z.string().datetime().nullable().optional(),
    currency: z.string().trim().length(3).optional(),
    totalInstallments: z.number().int().min(1).optional(),
    frequency: installmentFrequency.optional(),
    frequencyInterval: z.number().int().min(1).max(999).optional(),
  });
export type UpdateDebt = z.infer<typeof updateDebtSchema>;

/** A movement linked to a debt (`debtId`) is either one of its payments or the loan itself
 * (`movementAccountId`). The loan goes the opposite way: lent money leaves and comes back. */
export function isDebtPayment(direction: DebtDirection, type: "INCOME" | "EXPENSE"): boolean {
  return type === (direction === "OWED_TO_YOU" ? "INCOME" : "EXPENSE");
}
