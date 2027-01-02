import { z } from "zod";

import { accountType, type AccountType } from "../common/account-type";
import { moneyString } from "../common/money";
import { rowId } from "../common/row-id";
import type { InstitutionKind } from "../reference";

export * from "./account-number";

/** Accounts domain contracts (BankAccount + cards). Money as decimal strings. */

/** Defined in `common/` so `reference` can use it too (see that file); re-exported
 * here because this is the domain that owns the concept. */
export { accountType, type AccountType };

/**
 * Deposit-taking account types are the ones you'd transfer money TO, so they
 * require a real `accountNumber` — a prepaid account included: it is funded by
 * transferring to its own number. CREDIT_CARD/INVESTMENT/CASH keep it optional.
 */
export const ACCOUNT_NUMBER_REQUIRED_TYPES: AccountType[] = [
  "CHECKING",
  "SIGHT",
  "SAVINGS",
  "PREPAID",
];

export function isAccountNumberRequired(type: AccountType): boolean {
  return ACCOUNT_NUMBER_REQUIRED_TYPES.includes(type);
}

/**
 * Deposit-taking account types (CHECKING/SIGHT/SAVINGS) can only be held at a bank,
 * so the institution picker narrows to `kind: "BANK"`. INVESTMENT and CREDIT_CARD are
 * left unfiltered: `kind` only distinguishes banks from non-bank *card* issuers, and
 * neither bucket cleanly represents investment managers (e.g. Fintual is seeded as a
 * NON_BANK_ISSUER for an unrelated prepaid-card entity, not because it's a card
 * issuer as an investment platform) — CREDIT_CARD, meanwhile, can legitimately be
 * issued by either kind. CASH has no institution field at all.
 */
export function institutionKindForAccountType(type: AccountType): InstitutionKind | undefined {
  const bankOnlyTypes: AccountType[] = ["CHECKING", "SIGHT", "SAVINGS"];
  return bankOnlyTypes.includes(type) ? "BANK" : undefined;
}

/**
 * Cash is the one account that exists whether or not an app models it — the notes
 * in a wallet. Every user keeps at least one, so the LAST cash account can't be
 * deleted (`CASH_ACCOUNT_REQUIRED`); a second one (a stash at home) still can.
 */
export function isDeletableAccount(type: AccountType, cashAccountCount: number): boolean {
  return type !== "CASH" || cashAccountCount > 1;
}

export const accountStatus = z.enum(["ACTIVE", "INACTIVE"]);
export type AccountStatus = z.infer<typeof accountStatus>;

/** Whether the user intends to pay the credit statement manually or automatically.
 * Stored preference only — AUTOMATIC has no functional effect yet (see docs/PENDING.md). */
export const billingPaymentMethod = z.enum(["MANUAL", "AUTOMATIC"]);
export type BillingPaymentMethod = z.infer<typeof billingPaymentMethod>;

/** How a credit account's statement cut-off (`billingCycleDay`) is counted.
 * BUSINESS_DAY (días hábiles — the default for a new account) counts only
 * Mon-Fri Chilean business days, e.g. BCI's real-world "20 días hábiles"
 * after the previous period closed. CALENDAR_DAY is the original fixed
 * day-of-month behavior, kept for accounts already configured that way. */
export const billingCycleType = z.enum(["BUSINESS_DAY", "CALENDAR_DAY"]);
export type BillingCycleType = z.infer<typeof billingCycleType>;

// --- Cards (payment instruments; the physical "plastic") ---

export const cardKind = z.enum(["CREDIT", "DEBIT", "PREPAID"]);
export type CardKind = z.infer<typeof cardKind>;

/**
 * Which payment instruments each account type may carry. An empty list means the
 * account never has a card of its own (INVESTMENT/CASH: their funds move by
 * transferring into a cardable account first).
 *
 * Each product is kept apart because each holds a different kind of money:
 *  - CHECKING/SIGHT hold cash and are spent with a DEBIT card. **A credit card is
 *    NOT a channel onto a checking balance**: a purchase on it doesn't take money
 *    out of the account, it opens a debt with its own statement, minimum payment
 *    and cycle. Banks SELL them together as a "plan", but they are separate
 *    products with separate balances — so a credit card lives on its own
 *    `CREDIT_CARD` account here, and the payment of its statement is the
 *    (single, real) expense that leaves the checking account.
 *  - SAVINGS holds cash too and may carry a DEBIT card, used almost exclusively
 *    to withdraw at an ATM (BancoEstado, Coopeuch); the withdrawal limits that
 *    protect its interest are the bank's business, not this app's.
 *  - PREPAID holds funds provisioned up front and is spent ONLY with prepaid cards.
 */
export const ALLOWED_CARD_KINDS: Record<AccountType, CardKind[]> = {
  CHECKING: ["DEBIT"],
  SIGHT: ["DEBIT"],
  SAVINGS: ["DEBIT"],
  CREDIT_CARD: ["CREDIT"],
  PREPAID: ["PREPAID"],
  INVESTMENT: [],
  CASH: [],
};

export function allowedCardKinds(type: AccountType): CardKind[] {
  return ALLOWED_CARD_KINDS[type];
}

/** Whether this account type carries cards at all (any kind). */
export function isCardableAccountType(type: AccountType): boolean {
  return allowedCardKinds(type).length > 0;
}

export function isCardKindAllowed(type: AccountType, kind: CardKind): boolean {
  return allowedCardKinds(type).includes(kind);
}

/**
 * A card-specific sub-limit for one currency — optional and narrower than the
 * account's own shared `creditLimit` pool, which remains the master cap across
 * every card on the account. Only meaningful for CREDIT-kind cards.
 */
export const cardLimitSchema = z.object({
  id: rowId,
  currency: z.string(),
  limitAmount: moneyString,
  /** Reconciled used = usedInitial + Σexpense − Σincome on this card+currency (derived). */
  used: moneyString,
});
export type CardLimit = z.infer<typeof cardLimitSchema>;

/** At most this many currency lines on one account or card (the MVP has 3 currencies). */
export const ACCOUNT_CURRENCY_LINES_MAX = 10;
/** At most this many cards created inline with one account. */
export const ACCOUNT_CARDS_MAX = 20;

export const createCardLimitSchema = z.object({
  currency: z.string().trim().length(3),
  limitAmount: moneyString,
  usedInitial: moneyString.optional(),
});
export type CreateCardLimit = z.infer<typeof createCardLimitSchema>;

/** Processing network a card runs on (Redcompra = the Chilean domestic one). */
export const cardNetwork = z.enum(["VISA", "MASTERCARD", "AMEX", "REDCOMPRA", "OTHER"]);
export type CardNetwork = z.infer<typeof cardNetwork>;

export const cardSchema = z.object({
  id: rowId,
  name: z.string(),
  kind: cardKind,
  last4: z.string().regex(/^\d{4}$/),
  expiryMonth: z.number().int().min(1).max(12),
  expiryYear: z.number().int().min(2000).max(2100),
  isActive: z.boolean(),
  /** The account's titular card (spec 039): exactly one per credit account, always active.
   * It uses 100% of the account's credit in every currency and has no sub-limits of its
   * own. Assigned to the first CREDIT card, changed with `make-primary`/`replace-primary`. */
  isPrimary: z.boolean(),
  /** No plastic: one of several virtual cards an issuer hands out on the same
   * account, often disposable. */
  isVirtual: z.boolean(),
  /** Issued to someone else against the same account or credit line — the charge
   * is still the holder's, but the app can say who made it. */
  isAdditional: z.boolean(),
  /** Name on the card, when it isn't the account owner's. */
  cardholderName: z.string().nullable(),
  /** Processing network, when known. */
  network: cardNetwork.nullable(),
  /** This CREDIT card's own Σexpense − Σincome, in the account's own currency
   * (derived) — its own contribution, whether it shares the account pool or
   * carries its own CardLimit. No seed baseline (only the account and a
   * CardLimit have one), so pre-existing debt not tied to a transaction isn't
   * reflected here even though it is in the account's own `creditUsed`. "0"
   * for non-CREDIT cards. */
  ownUsed: moneyString,
  /** An additional card's sub-limits, one per currency, each within the account's credit
   * in that currency. On the PRIMARY card: a read-only mirror of the account's credit in
   * OTHER currencies (`creditPools`), kept for clients older than spec 039.
   * @deprecated on the primary card — read `BankAccount.creditPools`. */
  limits: z.array(cardLimitSchema),
});
export type Card = z.infer<typeof cardSchema>;

/**
 * Card creation — ONLY last4 is accepted; the full PAN must never be sent.
 * For a CREDIT card, exactly one of these applies (enforced server-side, since
 * "is this the account's primary card" depends on what else already exists):
 *  - it becomes the account's PRIMARY (its first CREDIT card): an entry in the
 *    account's own currency is written to the account's creditLimit/creditUsedInitial
 *    (optional when the account already has a credit limit); entries in OTHER
 *    currencies become the ACCOUNT's credit in those currencies (spec 039) — never a
 *    CardLimit on the card.
 *  - it's an additional card sharing the account's credit: `usesAccountPool: true`
 *    (the default), `limits` ignored.
 *  - it's an additional card with sub-limits ("tope propio"): `usesAccountPool:
 *    false` + `limits` (one entry per currency, each within the account's credit in
 *    that currency).
 */
export const createCardSchema = z.object({
  name: z.string().trim().min(1).max(80),
  kind: cardKind,
  last4: z.string().regex(/^\d{4}$/, "must be exactly 4 digits"),
  expiryMonth: z.number().int().min(1).max(12),
  expiryYear: z.number().int().min(2000).max(2100),
  isActive: z.boolean().optional().default(true),
  /** No plastic — several of these can share one account (MACH, Tenpo, Chek). */
  isVirtual: z.boolean().optional().default(false),
  /** Issued to another person against the same account or credit line. */
  isAdditional: z.boolean().optional().default(false),
  cardholderName: z.string().trim().max(80).nullish(),
  network: cardNetwork.nullish(),
  /** Non-primary CREDIT cards only: share the account pool (true, default) or use `limits` instead. */
  usesAccountPool: z.boolean().optional().default(true),
  limits: z.array(createCardLimitSchema).max(ACCOUNT_CURRENCY_LINES_MAX).optional(),
});
export type CreateCard = z.infer<typeof createCardSchema>;

/**
 * One of the account's credit lines, by currency (spec 039): the account's own
 * currency (same numbers as `creditLimit`/`creditUsed` below) plus one entry per
 * OTHER currency the account has credit in (USD on a CLP card). Every card of the
 * account spends from these; an additional card's sub-limits are NOT included
 * (they stay on that card, within these).
 */
export const creditPoolSchema = z.object({
  currency: z.string(),
  limit: moneyString,
  used: moneyString,
  /** What was already owed before the first movement in the app. */
  usedInitial: moneyString.optional(),
});
export type CreditPool = z.infer<typeof creditPoolSchema>;

/** The account's credit in a currency OTHER than its own (input of create/update). */
export const extraCreditLimitSchema = z.object({
  currency: z.string().trim().length(3),
  limitAmount: moneyString,
  usedInitial: moneyString.optional(),
});
export type ExtraCreditLimit = z.infer<typeof extraCreditLimitSchema>;

/** Is every extra credit line valid against the account's currency: another currency,
 * each once, a positive limit? (The domain enforces the same; this lets the forms say it.) */
export function areValidExtraCreditLimits(
  currency: string | undefined,
  limits: readonly ExtraCreditLimit[] | undefined,
): boolean {
  if (!limits) return true;
  const seen = new Set<string>();
  for (const l of limits) {
    if (l.currency === currency || seen.has(l.currency)) return false;
    if (!(Number(l.limitAmount) > 0)) return false;
    seen.add(l.currency);
  }
  return true;
}

/** The card that takes the primary's place when it's deactivated or deleted:
 * always a CREDIT card, using 100% of the account's credit (no limits). */
export const newPrimaryCardSchema = createCardSchema.pick({
  name: true,
  last4: true,
  expiryMonth: true,
  expiryYear: true,
  isVirtual: true,
  isAdditional: true,
  cardholderName: true,
  network: true,
});
export type NewPrimaryCard = z.infer<typeof newPrimaryCardSchema>;

/** `POST /accounts/:id/cards/:cardId/replace-primary` (spec 039). */
export const replacePrimaryCardSchema = z.object({
  action: z.enum(["DEACTIVATE", "DELETE"]),
  replacement: z.union([
    z.object({ cardId: rowId }).strict(),
    z.object({ newCard: newPrimaryCardSchema }).strict(),
  ]),
});
export type ReplacePrimaryCard = z.infer<typeof replacePrimaryCardSchema>;

/** A credit account whose CREDIT cards have no ACTIVE primary (data from before spec
 * 039, when deactivating the primary was allowed) must pick one. */
export function needsPrimaryCard(account: {
  cards: readonly Pick<Card, "kind" | "isPrimary" | "isActive">[];
}): boolean {
  const credit = account.cards.filter((c) => c.kind === "CREDIT");
  return credit.length > 0 && !credit.some((c) => c.isPrimary && c.isActive);
}

/** Account types that can hold an overdraft line: the ones holding cash you can
 * overdraw. A savings account is not overdrawn, and prepaid never goes negative. */
export const OVERDRAFT_ACCOUNT_TYPES: AccountType[] = ["CHECKING", "SIGHT"];

/** Account types that can carry a maximum balance: the ones a regulator or a
 * contract caps (a sight account like CuentaRUT, a prepaid account). */
export const BALANCE_CEILING_ACCOUNT_TYPES: AccountType[] = ["SIGHT", "PREPAID", "SAVINGS"];

export function allowsBalanceCeiling(type: AccountType): boolean {
  return BALANCE_CEILING_ACCOUNT_TYPES.includes(type);
}

export function allowsOverdraft(type: AccountType): boolean {
  return OVERDRAFT_ACCOUNT_TYPES.includes(type);
}

export const bankAccountSchema = z.object({
  id: rowId,
  name: z.string(),
  type: accountType,
  status: accountStatus,
  currency: z.string(),
  institution: z.string().nullable(),
  /** Linked financial institution (bank or non-bank issuer) id; null for cash/manual. */
  institutionId: rowId.nullable(),
  /** Resolved institution name (from the link), for display; null when unlinked. */
  institutionName: z.string().nullable(),
  /** Bank account number (free text, full — not a card PAN). Null for cash. */
  accountNumber: z.string().nullable(),
  /** The alias that identifies this account for transfers, where the market has
   * one (Argentina). Null elsewhere. */
  accountAlias: z.string().nullable(),
  initialBalance: moneyString,
  currentBalance: moneyString,
  /** How far below zero the balance may go (the bank's overdraft line on a current
   * account); "0" = none. Not a product of its own: it has no movements, it is the
   * floor this account's cash may reach. */
  overdraftLimit: moneyString,
  /** The most this account may hold (CuentaRUT and prepaid accounts are capped by
   * regulation). `null` = no ceiling declared, and then nothing is refused. */
  balanceCeiling: moneyString.nullable(),
  /** Credit pool for CREDIT_CARD accounts (shared by all its cards); "0" otherwise. */
  creditLimit: moneyString,
  /** Persisted, live used credit — seeded from creditUsedInitial, then mutated by
   * transactions and by paying down a CreditStatement (see POST /accounts/:id/pay-credit).
   * "0" for non-credit accounts. No longer derived/recomputed on read. */
  creditUsed: moneyString,
  /** What was already owed before the first movement in the app (the pool's seed).
   * "0" for non-credit accounts. Lets an export rebuild the pool from history. */
  creditUsedInitial: moneyString.optional(),
  /** Money this account holds that is set aside for savings goals (open goals and ahorro
   * libre). It never left the account: `currentBalance` includes it, "available" is the
   * balance less these. Optional for older APIs. */
  savingsReservations: z
    .array(z.object({ savingsGoalId: rowId.nullable(), amount: moneyString }))
    .optional(),
  /** All credit pools by currency (own currency + primary card's extra currencies, if any). Empty for non-credit accounts. */
  creditPools: z.array(creditPoolSchema),
  /** Statement cut-off, meaning depends on `billingCycleType`: a day-of-month
   * (1-28) for CALENDAR_DAY, or a count of business days for BUSINESS_DAY.
   * Informational only — no automatic reset; usage only goes down via an
   * explicit "pay credit" action. Null = not configured yet. */
  billingCycleDay: z.number().int().min(1).max(28).nullable(),
  /** How `billingCycleDay` is counted. Días hábiles (BUSINESS_DAY) by default. */
  billingCycleType: billingCycleType,
  /** Manual (default) or automatic credit-statement payment preference. AUTOMATIC has no
   * functional effect yet (see docs/PENDING.md). */
  paymentMethod: billingPaymentMethod,
  /** When payment is due, counted from a period's own close. Meaning depends on
   * `paymentDueCycleType`: a count of business days (e.g. BCI's real-world "3
   * días hábiles") for BUSINESS_DAY, or a day-of-month for CALENDAR_DAY. Null =
   * no due date configured, and none is shown. */
  paymentDueDay: z.number().int().min(1).max(28).nullable(),
  /** How `paymentDueDay` is counted — independent of `billingCycleType`
   * (generation): an issuer can generate on a fixed day-of-month but still owe
   * payment N business days later, or vice versa. Días hábiles by default. */
  paymentDueCycleType: billingCycleType,
  /** Percentage of a statement that counts as its minimum payment (e.g. "5" = 5%).
   * No universal rule exists — each issuer sets its own — so it's per account.
   * Null = no minimum defined, and the UI offers no "minimum" option. */
  minimumPaymentPercent: z.string().nullable(),
  /** Spec 045: the card pays its statements itself. Null = it doesn't; `fromAccountId` null = the
   * source account is gone and another has to be chosen. Optional: older APIs omit it. */
  autoPay: z.object({ fromAccountId: rowId.nullable(), since: z.string() }).nullable().optional(),
  /** Reconciled running balance, one point per day over a trailing window (oldest→newest, ends at currentBalance). For sparklines. */
  balanceSeries: z.array(moneyString),
  /** Percent change across `balanceSeries` (e.g. "2.1"); null when the window has no meaningful baseline. */
  balanceChangePct: z.string().nullable(),
  cards: z.array(cardSchema),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type BankAccount = z.infer<typeof bankAccountSchema>;

/** The plain object half of the create shape. Kept separate because each `.refine()`
 * wraps the schema in a `ZodEffects`, which has neither `.partial()` nor a
 * chainable `.innerType()` — the PATCH shape derives from THIS. */
const bankAccountFieldsSchema = z.object({
  name: z.string().trim().min(1).max(120),
  type: accountType.default("CHECKING"),
  status: accountStatus.default("ACTIVE"),
  currency: z.string().trim().length(3).default("CLP"),
  institution: z.string().trim().max(120).optional(),
  institutionId: rowId.optional(),
  accountNumber: z.string().trim().max(50).optional(),
  accountAlias: z.string().trim().max(40).nullish(),
  initialBalance: moneyString.optional(),
  /** Overdraft line granted on this account (CHECKING/SIGHT only). */
  overdraftLimit: moneyString.optional(),
  /** Maximum balance this account may hold (SIGHT/PREPAID/SAVINGS only). */
  balanceCeiling: moneyString.nullish(),
  /** For CREDIT_CARD accounts: the credit pool and any pre-existing used seed. */
  creditLimit: moneyString.optional(),
  creditUsedInitial: moneyString.optional(),
  /** Statement cut-off (1-28); omit/null to leave unconfigured. Advanced setting —
   * intentionally not exposed in the create-account UI, only editable afterward. */
  billingCycleDay: z.number().int().min(1).max(28).nullable().optional(),
  /** Días hábiles (default) or a fixed day-of-month. */
  billingCycleType: billingCycleType.default("BUSINESS_DAY"),
  /** Advanced setting — not exposed in the create-account UI, only editable afterward. */
  paymentMethod: billingPaymentMethod.default("MANUAL"),
  /** When payment is due, counted from a period's close; omit/null to leave
   * unconfigured. Meaning depends on `paymentDueCycleType`. */
  paymentDueDay: z.number().int().min(1).max(28).nullable().optional(),
  /** Días hábiles (default) or a fixed day-of-month — independent of
   * `billingCycleType`. */
  paymentDueCycleType: billingCycleType.default("BUSINESS_DAY"),
  /** Minimum-payment percentage (0-100); null clears it. */
  minimumPaymentPercent: z.string().nullable().optional(),
  /** CREDIT_CARD accounts: credit in currencies OTHER than the account's (spec 039).
   * On an update, present = replaces the whole set, absent = unchanged. */
  extraCreditLimits: z.array(extraCreditLimitSchema).max(ACCOUNT_CURRENCY_LINES_MAX).optional(),
  cards: z.array(createCardSchema).max(ACCOUNT_CARDS_MAX).optional(),
});

export const createBankAccountSchema = bankAccountFieldsSchema
  .refine((v) => !isAccountNumberRequired(v.type) || !!v.accountNumber?.trim(), {
    message: "accountNumber is required for this account type",
    path: ["accountNumber"],
  })
  // A prepaid account holds provisioned funds: it has no credit line, so it can't
  // start owing money, and none of the credit/billing settings apply to it.
  .refine((v) => v.type !== "PREPAID" || !v.initialBalance || !v.initialBalance.startsWith("-"), {
    message: "a prepaid account cannot start with a negative balance",
    path: ["initialBalance"],
  })
  // A credit pool and its billing settings belong to the account that IS a credit
  // line. No other type has one: a checking account's cash and a credit card's
  // debt are different products (see `ALLOWED_CARD_KINDS`).
  .refine((v) => v.type === "CREDIT_CARD" || !hasCreditSettings(v), {
    message: "only a credit-line account has a credit line and billing settings",
    path: ["creditLimit"],
  })
  // An overdraft is the floor of a cash balance: only the account types that hold
  // spendable cash can have one, and it is never negative.
  // "0" is not "has an overdraft" — it is what every account without one sends.
  .refine((v) => !isNonZeroMoney(v.overdraftLimit) || allowsOverdraft(v.type), {
    message: "only a checking or sight account can have an overdraft line",
    path: ["overdraftLimit"],
  })
  .refine((v) => !v.overdraftLimit?.startsWith("-"), {
    message: "an overdraft line cannot be negative",
    path: ["overdraftLimit"],
  })
  .refine((v) => !v.balanceCeiling || allowsBalanceCeiling(v.type), {
    message: "this account type has no balance ceiling",
    path: ["balanceCeiling"],
  })
  // The kinds a card may take depend on the account carrying it; the inline
  // `cards[]` path must obey the same matrix the dedicated card endpoints do.
  .refine((v) => (v.cards ?? []).every((c) => isCardKindAllowed(v.type, c.kind)), {
    message: "this card kind is not allowed on this account type",
    path: ["cards"],
  })
  // Credit in other currencies belongs to a credit card account, in currencies other
  // than its own, each once, with a positive limit.
  .refine((v) => !v.extraCreditLimits?.length || v.type === "CREDIT_CARD", {
    message: "only a credit card account has credit in other currencies",
    path: ["extraCreditLimits"],
  })
  .refine((v) => areValidExtraCreditLimits(v.currency, v.extraCreditLimits), {
    message: "each extra credit line must be another currency, once, with a positive limit",
    path: ["extraCreditLimits"],
  });

function hasCreditSettings(v: {
  creditLimit?: string;
  creditUsedInitial?: string;
  billingCycleDay?: number | null;
  paymentDueDay?: number | null;
  minimumPaymentPercent?: string | null;
}): boolean {
  return (
    isNonZeroMoney(v.creditLimit) ||
    isNonZeroMoney(v.creditUsedInitial) ||
    v.billingCycleDay != null ||
    v.paymentDueDay != null ||
    v.minimumPaymentPercent != null
  );
}

function isNonZeroMoney(value: string | undefined): boolean {
  return value != null && Number(value) !== 0;
}
export type CreateBankAccount = z.infer<typeof createBankAccountSchema>;

// `.partial()` isn't available on a ZodEffects (refined) schema, so derive the
// update shape from the plain fields. `type` may be omitted on a PATCH, so none of
// the create-time refinements is (or can be) replicated here — they're enforced in
// the aggregate instead, where the current row's type is known.
//
// zod v4 changed `.partial()` to keep a field's `.default(...)` active even when
// the key is absent from the input — under v3 an omitted key stayed `undefined`
// there, which is what every `patch.x !== undefined` check in the aggregate's
// `applyUpdate` relies on to mean "not sent". Left alone, a v4 `.partial()` would
// silently resurrect `type`/`status`/`currency`/`billingCycleType`/`paymentMethod`/
// `paymentDueCycleType` to their create-time defaults on ANY partial update that
// omits them — e.g. renaming an account would also reset its type to CHECKING.
// These six are re-declared here without their default to keep the old semantics.
export const updateBankAccountSchema = bankAccountFieldsSchema.partial().extend({
  type: accountType.optional(),
  status: accountStatus.optional(),
  currency: z.string().trim().length(3).optional(),
  billingCycleType: billingCycleType.optional(),
  paymentMethod: billingPaymentMethod.optional(),
  paymentDueCycleType: billingCycleType.optional(),
});
export type UpdateBankAccount = z.infer<typeof updateBankAccountSchema>;

export const setAccountStatusSchema = z.object({ status: accountStatus });
export type SetAccountStatus = z.infer<typeof setAccountStatusSchema>;

/** Money that goes back to ANOTHER account when something related is deleted. */
export const accountRestorationSchema = z.object({
  accountId: rowId,
  /** Signed: what that account's balance moves by. */
  amount: moneyString,
  currency: z.string(),
});
export type AccountRestoration = z.infer<typeof accountRestorationSchema>;

/**
 * What deleting an account can take with it, counted before the user decides
 * (`GET /accounts/:id/deletion-impact`). Each group is optional in the delete
 * request; whatever is not chosen stays in the app, unlinked from the account.
 */
export const accountDeletionImpactSchema = z.object({
  movements: z.object({
    /** The account's own movements. */
    count: z.number().int().nonnegative(),
    /** Transfers with another account: both legs go. */
    transfers: z.number().int().nonnegative(),
    /** Payments/prepayments of its billing periods made from other accounts. */
    paymentsFromOtherAccounts: z.number().int().nonnegative(),
    restorations: z.array(accountRestorationSchema),
  }),
  installmentPlans: z.object({
    count: z.number().int().nonnegative(),
    /** Their movements outside this account, undone like deleting the plan. */
    restorations: z.array(accountRestorationSchema),
  }),
  recurring: z.object({ count: z.number().int().nonnegative() }),
  savingsEntries: z.object({ count: z.number().int().nonnegative() }),
  /** Never deleted with the account — only unlinked. */
  linkedDebts: z.object({ count: z.number().int().nonnegative() }),
});
export type AccountDeletionImpact = z.infer<typeof accountDeletionImpactSchema>;

/** `DELETE /accounts/:id` body: which related data goes with the account.
 * Everything defaults to `false` — the account alone, as before. */
export const removeAccountSchema = z
  .object({
    movements: z.boolean().default(false),
    installmentPlans: z.boolean().default(false),
    recurring: z.boolean().default(false),
    savingsEntries: z.boolean().default(false),
  })
  .default({
    movements: false,
    installmentPlans: false,
    recurring: false,
    savingsEntries: false,
  });
export type RemoveAccount = z.infer<typeof removeAccountSchema>;

/** Derived (not persisted) lifecycle of a `CreditStatement`: OPEN (still accumulating
 * — transactions keep linking to it), PENDING (closed by generation, awaiting
 * payment), PAID. */
/** Any payment — the total, the minimum or anything between — SETTLES the period,
 * and the shortfall is carried into the next one as its `carriedOverAmount`. A
 * period settled with less than its total is therefore not payable either, but it
 * reports **PARTIALLY_PAID** rather than PAID: what was actually covered
 * (`paidAmount`) is a fact worth naming instead of hiding behind "Pagada". */
/** Spec 028: TRANSFERRED is the third terminal state — a period in another currency
 * that went overdue unpaid and was converted by the bank into a charge on the
 * account-currency period. */
export const creditStatementStatus = z.enum([
  "OPEN",
  "PENDING",
  "PARTIALLY_PAID",
  "PAID",
  "TRANSFERRED",
]);
export type CreditStatementStatus = z.infer<typeof creditStatementStatus>;

/** Whether a period is settled — paid (in full or short) or transferred. Test THIS,
 * never `status === "PAID"`: a short payment settles as PARTIALLY_PAID and a
 * transfer as TRANSFERRED, and both are just as final. */
export function isSettled(s: { paidAt: string | null; transferredAt: string | null }): boolean {
  return s.paidAt !== null || s.transferredAt !== null;
}

/**
 * Spec 028 (FR-011): whether a period can be transferred to the account's currency —
 * the API refuses it with the same rule (`STATEMENT_NOT_TRANSFERABLE`), so the
 * button and the endpoint can never disagree. A period in ANOTHER currency, closed,
 * not settled, still owing something, and past its due date (or with no due date
 * configured at all, in which case closing is enough).
 */
export function canTransferStatement(
  s: {
    currency: string;
    closedAt: string | null;
    paidAt: string | null;
    transferredAt: string | null;
    remainingAmount: string;
    dueDate: string | null;
  },
  accountCurrency: string,
  today: Date,
): boolean {
  if (s.currency === accountCurrency) return false;
  if (s.closedAt === null || isSettled(s)) return false;
  if (!(Number(s.remainingAmount) > 0)) return false;
  return s.dueDate === null || new Date(s.dueDate).getTime() < today.getTime();
}

/** SCHEDULED: pays itself on its date. EXCLUDED: the person took it out. NOT_COVERED: it was due
 * before the automatic payment was turned on. OTHER_CURRENCY: the app can't know how much the bank
 * charged. NO_SOURCE: the account it was paid from is gone. */
export const statementAutoPayStatus = z.enum([
  "SCHEDULED",
  "EXCLUDED",
  "NOT_COVERED",
  "OTHER_CURRENCY",
  "NO_SOURCE",
]);
export type StatementAutoPayStatus = z.infer<typeof statementAutoPayStatus>;

/** A billing period ("facturación") for an account's shared credit pool. While
 * unpaid, `amount` is the LIVE sum of transactions linked to it (computed
 * server-side, not user-editable); once paid, it's a frozen snapshot that CAN be
 * corrected manually (no cascade to the linked payment or to `creditUsed` —
 * a deliberate simplification for personal use). */
export const creditStatementSchema = z.object({
  id: rowId,
  accountId: rowId,
  status: creditStatementStatus,
  periodStart: z.string(),
  /** Set once generation seals this period (cron or manual button). Null while OPEN. */
  closedAt: z.string().nullable(),
  /** Set once paid. Null while OPEN/PENDING. */
  paidAt: z.string().nullable(),
  /** When payment is due — the account's configured `paymentDueDay` business
   * days directly after this period's own close. Null while OPEN (nothing to
   * count from yet) or when the account has no `paymentDueDay` configured. */
  dueDate: z.string().nullable(),
  /** When THIS period itself would close — the account's `billingCycleDay`
   * boundary counted from `periodStart`. Only meaningful while OPEN (a
   * closed/paid period already has its real `closedAt`); null once closed, or
   * for an OPEN one when the account has no `billingCycleDay` configured. Lets
   * the UI show a real deadline instead of "hasta hoy", and refuse "Generar
   * facturación" before that date — the period can't be billed early. */
  nextClosingDate: z.string().nullable(),
  /** Everything this period owes: its own movements PLUS `carriedOverAmount`. */
  amount: moneyString,
  /** What was actually paid. "0" until the period is paid; may be less than
   * `amount` — the difference went to the next period. */
  paidAmount: moneyString,
  /** Debt brought forward from the previous period, because that one was settled
   * with less than its total. Already included in `amount`. "0" normally. */
  carriedOverAmount: moneyString,
  /** Sum of every prepago (spec 019) applied against this period while it was
   * still OPEN — already netted OUT of `amount` above (so `amount` is always
   * what's genuinely left to bill/pay, prepagos included). "0" for a period
   * that never received one. */
  prepaidAmount: moneyString,
  /** The period this one's shortfall was rolled into. Null when paid in full. */
  carriedToId: rowId.nullable(),
  /** What's still owed for this period: `amount` − `paidAmount`, never negative.
   * Always "0" once paid — the shortfall is owed in the NEXT period, not here. */
  remainingAmount: moneyString,
  /** The minimum this period accepts as a payment, from the account's configured
   * percentage. Null when the account has no minimum configured. */
  minimumAmount: moneyString.nullable(),
  /** What the period is made of. Derived from the transactions linked to it —
   * purchases vs. installment charges — never stored. */
  breakdown: z.object({
    purchases: moneyString,
    installments: moneyString,
    /** How many installment charges make up `installments`. */
    installmentCount: z.number().int(),
  }),
  /** The bank account paid from, if paid. Null otherwise. */
  paidFromAccountId: rowId.nullable(),
  /** The real EXPENSE transaction created on `paidFromAccountId` at pay time. */
  paidTransactionId: rowId.nullable(),
  /** Spec 028: the period's currency — the account's own, or one its primary card
   * holds a limit in. Amounts above are in THIS currency, never converted. */
  currency: z.string(),
  /** Spec 028: when the bank converted this (foreign-currency) period into a charge
   * on the account-currency one. Null otherwise. */
  transferredAt: z.string().nullable(),
  /** What that charge was, in the ACCOUNT's currency. Null unless transferred. */
  transferredAmount: moneyString.nullable(),
  /** The account-currency period that received the charge. Null unless transferred. */
  transferredToId: rowId.nullable(),
  /** Whether "Traspasar" is offered right now — `canTransferStatement`. */
  canTransfer: z.boolean(),
  /** Only while TRANSFERRED: exactly what "Deshacer traspaso" will revert, computed
   * by the same function the server applies (Constitution Principle I). */
  transferReversal: z
    .object({
      restoredAmount: moneyString,
      restoredCurrency: z.string(),
      removedAmount: moneyString,
      removedCurrency: z.string(),
    })
    .nullable(),
  /** Only while settled by a payment of the app's own: exactly what "Deshacer pago" will
   * revert, from the same function the server applies (Constitution Principle I). The money
   * that left `fromAccountId` goes back to it (for a period in another currency, the pesos it
   * cost); `restoresCredit` = the paid amount goes back onto the account's pool (a period in the
   * account's own currency); `carryOver` leaves the next period. */
  paymentReversal: z
    .object({
      paidAmount: moneyString,
      currency: z.string(),
      fromAccountId: rowId,
      carryOver: moneyString,
      restoresCredit: z.boolean(),
    })
    .nullable(),
  /** Spec 045: whether this unpaid statement will pay itself; null when it doesn't apply (open,
   * settled, no due date, or the card doesn't pay itself). Optional: older APIs omit it. */
  autoPay: z
    .object({
      status: statementAutoPayStatus,
      /** The day it pays itself (`YYYY-MM-DD`). */
      date: z.string(),
      fromAccountId: rowId.nullable(),
      /** Why the last attempt couldn't be recorded (an error code). */
      error: z.string().nullable(),
    })
    .nullable()
    .optional(),
  /** The person's own choice for this unsettled statement, shown even while the card doesn't pay
   * itself: turning it on respects it. Null = no choice. */
  autoPayMode: z.enum(["INCLUDED", "EXCLUDED"]).nullable().optional(),
  /** The payment it has was recorded by the app on the due date. */
  autoPaid: z.boolean().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type CreditStatement = z.infer<typeof creditStatementSchema>;

/** Turn the card's automatic payment on (from which account) or off. */
export const setAutoPaySchema = z.discriminatedUnion("enabled", [
  z.object({ enabled: z.literal(true), fromAccountId: rowId }),
  z.object({ enabled: z.literal(false) }),
]);
export type SetAutoPay = z.infer<typeof setAutoPaySchema>;

/** Leave ONE statement out of the automatic payment, or put it back. */
export const setStatementAutoPaySchema = z.object({ automatic: z.boolean() });
export type SetStatementAutoPay = z.infer<typeof setStatementAutoPaySchema>;

/** Pay a statement by choosing a source bank account (must not be CREDIT_CARD).
 *
 * `amount` omitted = pay everything owed. A smaller amount (typically the
 * minimum) still SETTLES the period: what it doesn't cover is carried into the
 * next period as its `carriedOverAmount`. Paying more than what's owed is
 * rejected (`PAYMENT_EXCEEDS_REMAINING`) rather than silently capped — a wrong
 * figure in a money form must not be quietly "corrected". */
/** Spec 028 US3: transfer an overdue period in another currency to the account's own — the
 * bank converted it and charged it to the next statement. `amount` is that charge, in the
 * ACCOUNT's currency, read off the bank's statement (a suggestion from the recorded rate is
 * only ever a suggestion — the domain never compares the two currencies). */
export const transferStatementSchema = z.object({
  amount: moneyString,
  /** When the bank charged it; defaults to now. Dates the charge. */
  transferredAt: z.string().optional(),
});
export type TransferStatement = z.infer<typeof transferStatementSchema>;

export const payCreditStatementSchema = z.object({
  fromAccountId: rowId,
  /** In the STATEMENT's currency. */
  amount: moneyString.optional(),
  /** Spec 028: what left the source account, in ITS currency — required when that
   * differs from the statement's (`STATEMENT_PAYMENT_CURRENCY_AMBIGUOUS`); the two
   * are never compared, this app has no exchange rate. */
  chargedAmount: moneyString.optional(),
  /** When the payment happened; defaults to now. Dates the created expense too. */
  paidAt: z.string().optional(),
  /** Free-text note carried onto the payment movement (e.g. a transfer number). */
  reference: z.string().trim().max(200).optional(),
});
export type PayCreditStatement = z.infer<typeof payCreditStatementSchema>;

/** "Generar facturación": the user declares the period exactly as the bank's
 * statement prints it — start, close and payment due date — instead of the app
 * deriving them from a configured cycle (that configuration is deferred, see
 * `docs/PENDING.md`). Instants, not bare dates: the browser sends the START of
 * `periodStart`'s day and the END of `closedAt`'s/`dueDate`'s day in the user's
 * own time zone, so movements (recorded at local midnight) dated on the closing
 * day fall inside the period, and the next one starts the day after. Every OPEN
 * period of the account (one per currency) closes with these same dates. */
export const generateStatementSchema = z
  .object({
    periodStart: z.string().datetime(),
    closedAt: z.string().datetime(),
    dueDate: z.string().datetime(),
  })
  .refine((v) => new Date(v.closedAt).getTime() > new Date(v.periodStart).getTime(), {
    message: "STATEMENT_CLOSE_BEFORE_START",
    path: ["closedAt"],
  })
  .refine((v) => new Date(v.dueDate).getTime() >= new Date(v.closedAt).getTime(), {
    message: "STATEMENT_DUE_BEFORE_CLOSE",
    path: ["dueDate"],
  });
export type GenerateStatement = z.infer<typeof generateStatementSchema>;

/** Correct a generated statement's dates — same shape and rules as generating it.
 * The start and close can only move while the period is unsettled, and the close
 * only on the account's LATEST statement (the one before the open period); the due
 * date can always be corrected. */
export const updateStatementDatesSchema = generateStatementSchema;
export type UpdateStatementDates = GenerateStatement;

/** The start the "Generar facturación" form proposes: the day after the latest
 * close among `statements` (any currency — the cycle belongs to the account), or
 * null when the account was never billed. Returns a local `YYYY-MM-DD`. */
export function suggestedPeriodStart(
  statements: ReadonlyArray<{ closedAt: string | null }>,
): string | null {
  let latest: Date | null = null;
  for (const s of statements) {
    if (!s.closedAt) continue;
    const d = new Date(s.closedAt);
    if (!latest || d.getTime() > latest.getTime()) latest = d;
  }
  if (!latest) return null;
  const next = new Date(latest.getFullYear(), latest.getMonth(), latest.getDate() + 1);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${next.getFullYear()}-${pad(next.getMonth() + 1)}-${pad(next.getDate())}`;
}

/** Prepay (spec 019) against the account's CURRENTLY OPEN period — the tarjeta
 * equivalent of abonar antes de la fecha de corte. Unlike `payCreditStatementSchema`,
 * this NEVER closes the period: it only raises `CreditStatement.prepaidAmount` and
 * lowers `creditUsed`, and can be called more than once before the period actually
 * closes. `amount` is REQUIRED here (there is no "pay everything" shorthand — the
 * period is still accumulating, so "everything" keeps changing). */
export const prepayCreditStatementSchema = z.object({
  fromAccountId: rowId,
  amount: moneyString,
  /** Which statement the abono lowers: the open period (`CURRENT`, the default) or the one
   * after it (`NEXT`) — with an automatic payment the bank charges the current one in full.
   * `NEXT` only for a period in the account's own currency. */
  target: z.enum(["CURRENT", "NEXT"]).optional(),
  /** Spec 030: for a period in ANOTHER currency, what left the source account, in ITS
   * currency — required when that differs from the period's (the two amounts are never
   * compared). Ignored for a period in the account's own currency. */
  chargedAmount: moneyString.optional(),
  /** When the abono happened; defaults to now. Dates the created expense too. */
  paidAt: z.string().optional(),
  /** Free-text note carried onto the created movement — same field `pay` already offers. */
  reference: z.string().trim().max(200).optional(),
});
export type PrepayCreditStatement = z.infer<typeof prepayCreditStatementSchema>;

/** Correct what was actually paid on an ALREADY SETTLED period (`STATEMENT_NOT_PAID`
 * otherwise) — the figure was mistyped, or more was transferred later.
 *
 * This is NOT the retired manual "correct the period's amount": the period's total
 * still comes from its real movements (`POST .../sync`) and is never typed in. Only
 * the PAYMENT moves, and everything that followed from it moves with it: the payment
 * movement's amount, the source account's balance, the credit pool, and the shortfall
 * carried into the next period. It must be positive and cannot exceed the period's
 * total (`PAYMENT_EXCEEDS_REMAINING`); paying the total makes the period PAID. */
export const updateStatementPaymentSchema = z.object({
  amount: moneyString,
  /** Spec 028: for a statement in another currency, the corrected debit in the
   * source account's currency. */
  chargedAmount: moneyString.optional(),
});
export type UpdateStatementPayment = z.infer<typeof updateStatementPaymentSchema>;

/** Spec 028: transfer an overdue period in another currency to the account's
 * currency. `amount` is what the bank charged, in the ACCOUNT's currency — typed by
 * the user from their statement, never computed. */
export const transferCreditStatementSchema = z.object({
  amount: moneyString,
  /** When the bank applied it; defaults to now. Dates the created charge. */
  transferredAt: z.string().optional(),
});
export type TransferCreditStatement = z.infer<typeof transferCreditStatementSchema>;

/** List query filters. */
export const accountFiltersSchema = z.object({
  status: z.enum(["active", "inactive"]).optional(),
});
export type AccountFilters = z.infer<typeof accountFiltersSchema>;
