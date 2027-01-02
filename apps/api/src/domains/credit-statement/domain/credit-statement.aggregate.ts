import { addMoney, moneyToString, subtractMoney, toMoney } from "@finance/money";

import type { AutoPayMode } from "./auto-pay";
import {
  InvalidPaymentAmountError,
  PaymentExceedsRemainingError,
  StatementCorrectionTooLowError,
  StatementAlreadyPaidError,
  StatementNotClosedError,
  StatementNotOpenError,
  StatementNotPaidError,
  StatementPaymentNotUndoableError,
  StatementNotTransferableError,
  StatementNotTransferredError,
} from "./errors";
import { StatementClosedEvent } from "./events/statement-closed.event";
import { StatementPaidEvent } from "./events/statement-paid.event";
import type { CreditStatementState } from "./states/credit-statement-state";
import { OpenState } from "./states/open-state";
import { PaidState } from "./states/paid-state";
import { PartiallyPaidState } from "./states/partially-paid-state";
import { PendingState } from "./states/pending-state";
import { TransferredState } from "./states/transferred-state";

export interface CreditStatementProps {
  id: string;
  accountId: string;
  periodStart: Date;
  closedAt: Date | null;
  paidAt: Date | null;
  /** Payment due date typed at generation; null while OPEN or for a period
   * closed before it was recorded. */
  dueDate?: Date | null;
  /** The close scheduled for an OPEN period; generated with it when it arrives. */
  plannedCloseAt?: Date | null;
  /** Frozen only once PAID; while OPEN/PENDING this is the live linked-transactions
   * sum, supplied by the repository adapter (see `sumLinkedTransactions`). */
  amount: string;
  /** What was actually paid for this period ("0" until it is paid). May be less
   * than the period's total — the rest is carried into the next period. */
  paidAmount: string;
  /** Debt brought forward from the previous period (part of what this one owes). */
  carriedOverAmount: string;
  /** Sum of every prepago (spec 019) applied against this period. Subtracted
   * inside `totalFor()` — never negative, never more than the period's own
   * gross total (enforced by `changePrepayment`). */
  prepaidAmount: string;
  /** The period this one's leftover was rolled into, if any. */
  carriedToId: string | null;
  paidFromAccountId: string | null;
  paidTransactionId: string | null;
  /** Spec 028: the period's currency — the account's, or one its primary card holds
   * a limit in. Every amount above is in it. */
  currency: string;
  /** Spec 028: set when this (foreign-currency) period was transferred. */
  transferredAt: Date | null;
  /** What the bank charged for it, in the ACCOUNT's currency. */
  transferredAmount: string | null;
  /** The account-currency EXPENSE the transfer created. */
  transferTransactionId: string | null;
  /** The INCOME in this period's currency that settled its card's own limit. */
  settlementTransactionId: string | null;
  /** The account-currency period that received the transfer's charge. */
  transferredToId: string | null;
  /** Spec 045: the person's decision about paying this one automatically (null = follow the
   * account). Optional, like the two below, so a plain period needn't spell them out. */
  autoPayMode?: AutoPayMode;
  /** The payment it has was recorded by the app. */
  autoPaid?: boolean;
  /** Why the last automatic payment couldn't be recorded. */
  autoPayError?: string | null;
  createdAt: Date;
  updatedAt: Date;
}

/** How a statement was settled, which decides what correcting it moves (spec 045, R7). */
export type StatementSettlement = "UNPAID" | "FULL" | "SHORT" | "IMPORTED";

/**
 * `CreditStatement` (State pattern, FR-005): a billing period for an
 * account's shared credit pool. Lifecycle OPEN -> PENDING -> PAID, each stage
 * delegating "is this allowed right now" to its own state object — see
 * `domain/states/`.
 */
export class CreditStatement {
  private constructor(private props: CreditStatementProps) {}

  static fromPersistence(props: CreditStatementProps): CreditStatement {
    return new CreditStatement({ ...props });
  }

  get id(): string {
    return this.props.id;
  }

  get accountId(): string {
    return this.props.accountId;
  }

  get periodStart(): Date {
    return this.props.periodStart;
  }

  get closedAt(): Date | null {
    return this.props.closedAt;
  }

  get paidAt(): Date | null {
    return this.props.paidAt;
  }

  get amount(): string {
    return moneyToString(this.props.amount);
  }

  get paidAmount(): string {
    return moneyToString(this.props.paidAmount);
  }

  get carriedOverAmount(): string {
    return moneyToString(this.props.carriedOverAmount);
  }

  get prepaidAmount(): string {
    return moneyToString(this.props.prepaidAmount);
  }

  get carriedToId(): string | null {
    return this.props.carriedToId;
  }

  /**
   * What this period owes in total: its own movements plus whatever the previous
   * period left unpaid. The movements' sum is passed IN for the same reason
   * `remainingFor` takes it — until the period is settled it isn't stored.
   *
   * Spec 014, FR-010: `instalmentAmount` is the third summand — what this period
   * charged from instalment plans, stamped separately from `linkedAmount`'s ordinary
   * movements (a plan's PURCHASE movement is deliberately excluded from
   * `linkedAmount`; only its SCHEDULE bills here, one instalment at a time —
   * `research.md` R1/R4). Defaults to "0" so every pre-existing call site (a
   * non-credit-card period never has instalments to add) keeps behaving exactly as
   * before without having to pass it.
   *
   * Spec 019, R2: `prepaidAmount` is subtracted last — every prepago already
   * applied to this period comes off the total, whether the period is still OPEN
   * (live figure) or already PENDING (still live until it's actually paid). Never
   * negative: `changePrepayment` is what keeps `prepaidAmount` from ever exceeding
   * this same gross total, but a movement edited AFTER a prepago (e.g. a purchase
   * reduced in amount) could still transiently push the raw subtraction below
   * zero — clamped here rather than displaying a negative "owed" figure.
   */
  totalFor(linkedAmount: string, instalmentAmount = "0"): string {
    const net = subtractMoney(
      this.grossTotalFor(linkedAmount, instalmentAmount),
      this.props.prepaidAmount,
    );
    return toMoney(net).isNegative() ? moneyToString("0") : net;
  }

  /**
   * Spec 019: the period's total BEFORE any prepago is netted out — what
   * `changePrepayment` bounds its own cap against (the cap is "not more than
   * what's genuinely owed", which is this figure, not `totalFor`'s already-net
   * result). Same three summands `totalFor` itself adds, minus the subtraction.
   */
  grossTotalFor(linkedAmount: string, instalmentAmount = "0"): string {
    return addMoney(addMoney(linkedAmount, this.props.carriedOverAmount), instalmentAmount);
  }

  /** Receives the leftover of the period that came before it. Accumulates:
   * two periods in a row can each roll their remainder into the same open one. */
  receiveCarryOver(amount: string): void {
    this.props.carriedOverAmount = addMoney(this.props.carriedOverAmount, amount);
  }

  /** Records where this period's leftover went (its successor's id). */
  markCarriedTo(statementId: string): void {
    this.props.carriedToId = statementId;
  }

  /**
   * Spec 019: apply, correct, or undo a prepago against this period's GROSS total
   * (its movements + carry-over + instalments — i.e. `totalFor`'s result BEFORE
   * subtracting any prepaid amount, since that is exactly what this changes).
   *
   * One method covers all three shapes a prepago's own lifecycle takes,
   * expressed as old vs. new contribution — same convention
   * `update-transaction.handler.ts` already uses for its own credit/balance
   * deltas:
   *   - Create:  oldContribution = "0",           newContribution = amount
   *   - Edit:    oldContribution = previousAmount, newContribution = newAmount
   *   - Delete:  oldContribution = previousAmount, newContribution = "0"
   *
   * Creating a genuinely NEW prepago (`oldContribution === "0"`) requires the
   * period to still be OPEN (`StatementNotOpenError` otherwise) — once closed,
   * abonar happens by paying the resulting facturación instead. Correcting or
   * removing one already applied has NO such gate (FR-012/FR-013): the user must
   * be able to fix/undo it regardless of what happened to the period since.
   */
  changePrepayment(grossTotal: string, oldContribution: string, newContribution: string): void {
    if (toMoney(oldContribution).isZero() && !this.state.canPrepay()) {
      throw new StatementNotOpenError();
    }
    if (toMoney(newContribution).isNegative()) {
      throw new InvalidPaymentAmountError();
    }
    const nextPrepaid = addMoney(
      subtractMoney(this.props.prepaidAmount, oldContribution),
      newContribution,
    );
    // Only an abono that GROWS is capped: a deferred one can arrive at a period that owes less
    // than it, and lowering or deleting it must still be possible.
    const grows = toMoney(newContribution).greaterThan(toMoney(oldContribution));
    if (grows && toMoney(nextPrepaid).greaterThan(toMoney(grossTotal))) {
      throw new PaymentExceedsRemainingError();
    }
    this.props.prepaidAmount = moneyToString(nextPrepaid);
  }

  /** An abono for the statement AFTER this one: taken only while this period is OPEN and never
   * counted in it — it joins the next period's `prepaidAmount` when this one closes. */
  assertAcceptsDeferredPrepayment(amount: string): void {
    if (!this.state.canPrepay()) throw new StatementNotOpenError();
    if (!toMoney(amount).greaterThan(0)) throw new InvalidPaymentAmountError();
  }

  /**
   * Still owed for this period, given its total.
   *
   * The total is passed IN rather than read from `props.amount`: until a period
   * is settled its amount isn't stored at all — it's the live sum of its linked
   * transactions, which only the repository can produce. Freezing it early is
   * exactly the bug this avoids.
   */
  remainingFor(periodAmount: string): string {
    const remaining = subtractMoney(periodAmount, this.props.paidAmount);
    return toMoney(remaining).isNegative() ? moneyToString("0") : remaining;
  }

  get currency(): string {
    return this.props.currency;
  }

  get transferredAt(): Date | null {
    return this.props.transferredAt;
  }

  get transferredAmount(): string | null {
    return this.props.transferredAmount === null
      ? null
      : moneyToString(this.props.transferredAmount);
  }

  get transferTransactionId(): string | null {
    return this.props.transferTransactionId;
  }

  get settlementTransactionId(): string | null {
    return this.props.settlementTransactionId;
  }

  get transferredToId(): string | null {
    return this.props.transferredToId;
  }

  get paidFromAccountId(): string | null {
    return this.props.paidFromAccountId;
  }

  get paidTransactionId(): string | null {
    return this.props.paidTransactionId;
  }

  get autoPayMode(): AutoPayMode {
    return this.props.autoPayMode ?? null;
  }

  get autoPaid(): boolean {
    return this.props.autoPaid ?? false;
  }

  get autoPayError(): string | null {
    return this.props.autoPayError ?? null;
  }

  /** "No pagar sola esta vez" / "Volver a pagar sola". */
  setAutomatic(automatic: boolean): void {
    if (this.props.paidAt || this.props.transferredAt) throw new StatementAlreadyPaidError();
    this.props.autoPayMode = automatic ? "INCLUDED" : "EXCLUDED";
    this.props.autoPayError = null;
  }

  get settlement(): StatementSettlement {
    if (!this.props.paidAt) return "UNPAID";
    if (this.props.carriedToId) return "SHORT";
    // A payment of the app's own leaves its source or its movements; an imported one, nothing.
    return this.props.paidFromAccountId ||
      this.props.paidTransactionId ||
      this.props.settlementTransactionId
      ? "FULL"
      : "IMPORTED";
  }

  /**
   * Why the statement can't be corrected to `total`, or null. A settled period never ends up
   * owing less than what was paid for it (nor a payment of nothing): the payment itself is what
   * was wrong then, and it has to be undone first.
   */
  correctionBlockedBy(total: string): StatementCorrectionTooLowError | null {
    const tooLow =
      this.settlement === "FULL"
        ? !toMoney(total).greaterThan(0)
        : this.settlement === "SHORT" && toMoney(total).lessThan(toMoney(this.props.paidAmount));
    return tooLow ? new StatementCorrectionTooLowError() : null;
  }

  /** A movement entered, changed or left this settled period: its total follows, and with it the
   * payment (FULL) or what was carried forward (SHORT). An unpaid one has a live total already. */
  correctTotal(total: string): { paidDelta: string; carryOverDelta: string } {
    const blocked = this.correctionBlockedBy(total);
    if (blocked) throw blocked;
    if (this.settlement === "UNPAID") {
      return { paidDelta: moneyToString("0"), carryOverDelta: moneyToString("0") };
    }
    const { paidDelta, carryOverDelta } = this.syncAmount(total);
    return { paidDelta, carryOverDelta };
  }

  get createdAt(): Date {
    return this.props.createdAt;
  }

  get updatedAt(): Date {
    return this.props.updatedAt;
  }

  /** Derived from `closedAt`/`paidAt`/`paidAmount` — no stored `status` column.
   * A settled period whose payment fell short of its frozen total reports
   * PARTIALLY_PAID: any payment settles the period (see `payTowards`), so this is
   * a label on a terminal state, not a payable stage of its own. */
  get state(): CreditStatementState {
    if (this.props.transferredAt) return new TransferredState();
    if (this.props.paidAt) {
      return toMoney(this.props.paidAmount).lessThan(toMoney(this.props.amount))
        ? new PartiallyPaidState()
        : new PaidState();
    }
    if (this.props.closedAt) return new PendingState();
    return new OpenState();
  }

  toPersistenceState(): CreditStatementProps {
    return { ...this.props };
  }

  get dueDate(): Date | null {
    return this.props.dueDate ?? null;
  }

  /** "Generar facturación": seals an OPEN period with the dates the user read off
   * the bank's statement. The period's start moves to the declared one (an open
   * period starts where the previous close left it, which needn't match the
   * bank's own start date). Date-order and overlap checks happen in the handler,
   * which knows the account's other periods. */
  generate(dates: { periodStart: Date; closedAt: Date; dueDate: Date }): StatementClosedEvent {
    this.props.periodStart = dates.periodStart;
    this.props.dueDate = dates.dueDate;
    this.props.plannedCloseAt = null;
    return this.close(dates.closedAt);
  }

  get plannedCloseAt(): Date | null {
    return this.props.plannedCloseAt ?? null;
  }

  /** "Editar fechas" of the OPEN period: schedules its close and due date WITHOUT
   * closing it — the statement is generated when that close arrives (or earlier, from
   * "Generar facturación"). */
  scheduleClose(dates: { periodStart: Date; closedAt: Date; dueDate: Date }): void {
    if (this.props.closedAt) throw new StatementAlreadyPaidError();
    this.props.periodStart = dates.periodStart;
    this.props.plannedCloseAt = dates.closedAt;
    this.props.dueDate = dates.dueDate;
  }

  /** Correct a generated period's dates. Only a closed period has all three; the
   * caller decides which of them may still move (settled, latest-close rules). */
  changeDates(dates: { periodStart: Date; closedAt: Date; dueDate: Date }): void {
    if (!this.props.closedAt) throw new StatementNotClosedError();
    this.props.periodStart = dates.periodStart;
    this.props.closedAt = dates.closedAt;
    this.props.dueDate = dates.dueDate;
    this.props.autoPayError = null;
  }

  /** An OPEN period follows the close of the one before it: when that close moves,
   * so does this start. */
  reanchor(periodStart: Date): void {
    if (this.props.closedAt) throw new StatementAlreadyPaidError();
    this.props.periodStart = periodStart;
  }

  /** Seals an OPEN statement (generation, manual or cron). Eligibility/due-date
   * gating happens in the caller (via `BillingEligibilityStrategy` +
   * `nextBoundaryAfter`) before this is called — the aggregate only enforces
   * the state-machine part of the rule. */
  close(closedAt: Date): StatementClosedEvent {
    if (!this.state.canClose()) {
      throw new StatementAlreadyPaidError();
    }
    this.props.closedAt = closedAt;
    return new StatementClosedEvent(this.accountId, this.id, this.periodStart, closedAt);
  }

  /**
   * Pay this statement — in full, the minimum, or any amount in between.
   *
   * ANY payment settles the period: `paidAt` is stamped, the total freezes, and
   * whatever wasn't covered is returned as `carryOver` for the caller to roll into
   * the next period (which is where it will be owed from now on — a period never
   * stays half-payable). This mirrors how a real card statement works.
   *
   * `amount` must be positive and must not exceed what's owed — an overpayment is
   * rejected, not capped (`PaymentExceedsRemainingError`): a wrong figure in a
   * money form must never be quietly "corrected". Paying an OPEN period closes it.
   */
  payTowards(
    periodAmount: string,
    amount: string,
    fromAccountId: string,
    paymentTransactionId: string,
    when: Date,
    /** The settlement INCOME on the credit account (spec 030 for another currency, where it
     * lowers that limit; in the account's own currency it only shows the payment arriving). */
    settlementTransactionId: string | null = null,
    /** Recorded by the app on the due date (spec 045), not by the person. */
    automatic = false,
  ): { event: StatementPaidEvent; carryOver: string } {
    if (!this.state.canPay()) {
      throw new StatementAlreadyPaidError();
    }
    const paying = toMoney(amount);
    if (paying.lessThanOrEqualTo(0)) {
      throw new InvalidPaymentAmountError();
    }
    if (paying.greaterThan(toMoney(this.remainingFor(periodAmount)))) {
      throw new PaymentExceedsRemainingError();
    }

    // Closed and settled whatever the size of the payment: the period's total
    // freezes here, and the shortfall becomes the next period's problem.
    this.props.paidAmount = moneyToString(amount);
    this.props.amount = moneyToString(periodAmount);
    this.props.paidAt = when;
    this.props.paidFromAccountId = fromAccountId;
    this.props.paidTransactionId = paymentTransactionId;
    this.props.settlementTransactionId = settlementTransactionId;
    this.props.autoPaid = automatic;
    this.props.autoPayError = null;
    this.props.closedAt = this.props.closedAt ?? when;
    return {
      event: new StatementPaidEvent(
        this.accountId,
        this.id,
        moneyToString(amount),
        fromAccountId,
        paymentTransactionId,
      ),
      carryOver: subtractMoney(periodAmount, amount),
    };
  }

  /**
   * Exactly what "Deshacer pago" reverts, from what `payTowards` stored — the DTO shows it in
   * the confirmation and `undoStatementPaymentWithTx` applies it, so what the person is told and
   * what happens can never differ (Constitution Principle I). Null unless the period was settled
   * by a payment of the app's own (an imported one has no `paidFromAccountId`).
   *
   * `paymentTransactionId` can be null on a payment whose movement was deleted before deleting it
   * meant undoing the payment (the FK is SetNull): its money already went back, so only the
   * period's own state is undone then.
   */
  paymentReversal(accountCurrency: string): {
    /** What was paid, in the period's currency. */
    paidAmount: string;
    currency: string;
    fromAccountId: string;
    paymentTransactionId: string | null;
    /** Spec 030: the settlement INCOME of a period in another currency. */
    settlementTransactionId: string | null;
    /** The shortfall rolled into `carriedToId` ("0" when paid in full). */
    carryOver: string;
    carriedToId: string | null;
    /** Only a period in the account's own currency drew on the pool `creditUsed`. */
    restoresCredit: boolean;
  } | null {
    const p = this.props;
    if (!p.paidAt || !p.paidFromAccountId) return null;
    return {
      paidAmount: moneyToString(p.paidAmount),
      currency: p.currency,
      fromAccountId: p.paidFromAccountId,
      paymentTransactionId: p.paidTransactionId,
      settlementTransactionId: p.settlementTransactionId,
      carryOver: p.carriedToId ? subtractMoney(p.amount, p.paidAmount) : moneyToString("0"),
      carriedToId: p.carriedToId,
      restoresCredit: p.currency === accountCurrency,
    };
  }

  /** Undoes a payment: back to PENDING (the payment's fields cleared, `paidAmount` "0"),
   * returning the same `paymentReversal` the caller must apply to the movements, the source
   * account, the pool and the successor's carry-over. The close stays: undoing a payment
   * never reopens a period, even one the payment itself had closed. */
  undoPayment(
    accountCurrency: string,
  ): NonNullable<ReturnType<CreditStatement["paymentReversal"]>> {
    if (!this.props.paidAt) throw new StatementNotPaidError();
    const reversal = this.paymentReversal(accountCurrency);
    if (!reversal) throw new StatementPaymentNotUndoableError();
    this.props.paidAt = null;
    this.props.paidAmount = moneyToString("0");
    this.props.paidFromAccountId = null;
    this.props.paidTransactionId = null;
    this.props.settlementTransactionId = null;
    this.props.carriedToId = null;
    // It didn't happen, so the app must not record it again by itself (spec 045, FR-016).
    this.props.autoPaid = false;
    this.props.autoPayMode = "EXCLUDED";
    return reversal;
  }

  /**
   * Spec 028 (research R6): the bank converts an overdue period in another currency into a
   * charge on the account's own currency. What the period still owed (`remainingFor`) is
   * settled, its total freezes, and it becomes TRANSFERRED — terminal, like PAID, but with
   * `paidAt` left null so no payment logic ever reads it as paid from an account. The caller
   * writes the two movements (the settlement in this currency, the charge in the account's)
   * with the ids recorded here.
   *
   * Only from PENDING (`canTransfer`); the currency and due-date parts of the rule are the
   * caller's (`accounts.canTransferStatement`). `transferredAmount` is the account-currency
   * figure the bank charged — never compared with what it settled (no exchange rate decides it).
   */
  transferTowards(
    periodAmount: string,
    transferredAmount: string,
    ids: { settlementTransactionId: string; transferTransactionId: string; toStatementId: string },
    when: Date,
  ): { settled: string } {
    if (!this.state.canTransfer()) throw new StatementNotTransferableError();
    if (toMoney(transferredAmount).lessThanOrEqualTo(0)) throw new InvalidPaymentAmountError();
    const settled = this.remainingFor(periodAmount);
    if (!toMoney(settled).greaterThan(0)) throw new StatementNotTransferableError();
    this.props.amount = moneyToString(periodAmount);
    this.props.transferredAt = when;
    this.props.transferredAmount = moneyToString(transferredAmount);
    this.props.settlementTransactionId = ids.settlementTransactionId;
    this.props.transferTransactionId = ids.transferTransactionId;
    this.props.transferredToId = ids.toStatementId;
    return { settled };
  }

  /**
   * Exactly what "Deshacer traspaso" reverts, computed ONLY from what the transfer stored — the
   * DTO shows it in the confirmation and `UndoTransferStatementHandler` applies it, so what the
   * person is told and what happens can never differ (Constitution Principle I). Null unless
   * TRANSFERRED.
   */
  transferReversal(accountCurrency: string): {
    restoredAmount: string;
    restoredCurrency: string;
    removedAmount: string;
    removedCurrency: string;
    receivingStatementId: string;
    settlementTransactionId: string;
    transferTransactionId: string;
  } | null {
    const p = this.props;
    if (
      !p.transferredAt ||
      p.transferredAmount === null ||
      !p.transferredToId ||
      !p.settlementTransactionId ||
      !p.transferTransactionId
    ) {
      return null;
    }
    return {
      restoredAmount: this.remainingFor(p.amount),
      restoredCurrency: p.currency,
      removedAmount: moneyToString(p.transferredAmount),
      removedCurrency: accountCurrency,
      receivingStatementId: p.transferredToId,
      settlementTransactionId: p.settlementTransactionId,
      transferTransactionId: p.transferTransactionId,
    };
  }

  /** Undoes a transfer: back to PENDING (the five transfer fields cleared), returning the same
   * `transferReversal` the caller must apply to the movements and the pool. */
  undoTransfer(
    accountCurrency: string,
  ): NonNullable<ReturnType<CreditStatement["transferReversal"]>> {
    const reversal = this.transferReversal(accountCurrency);
    if (!reversal) throw new StatementNotTransferredError();
    this.props.transferredAt = null;
    this.props.transferredAmount = null;
    this.props.settlementTransactionId = null;
    this.props.transferTransactionId = null;
    this.props.transferredToId = null;
    return reversal;
  }

  /**
   * A period imported as already paid (template REPLACE, specs/027): same outcome as
   * `payTowards` — settled, total frozen, the shortfall returned to carry forward —
   * but with no payment movement of its own: the money that paid it is a transfer
   * in the same import, already counted in the account's pool.
   */
  settleImported(periodAmount: string, amount: string, when: Date): { carryOver: string } {
    if (!this.state.canPay()) throw new StatementAlreadyPaidError();
    if (toMoney(amount).lessThanOrEqualTo(0)) throw new InvalidPaymentAmountError();
    if (toMoney(amount).greaterThan(toMoney(this.remainingFor(periodAmount)))) {
      throw new PaymentExceedsRemainingError();
    }
    this.props.paidAmount = moneyToString(amount);
    this.props.amount = moneyToString(periodAmount);
    this.props.paidAt = when;
    this.props.closedAt = this.props.closedAt ?? when;
    return { carryOver: subtractMoney(periodAmount, amount) };
  }

  /**
   * Correct what was actually PAID on a settled period.
   *
   * The period's own total is untouched — that comes from its movements and is
   * only ever recomputed (`syncAmount`), never typed in. This moves the payment:
   * a figure entered wrong, or more money sent afterwards. The caller applies the
   * returned `paidDelta` to the payment movement, the source account's balance,
   * the credit pool and the shortfall carried into the next period — all of which
   * followed from the old figure and must follow the new one.
   *
   * Bounds are the same as a payment's: positive, and never more than the period
   * owes in total (`PaymentExceedsRemainingError`) — paying exactly the total makes
   * the period fully PAID again. `carryOver` is what the successor should now hold
   * (an absolute figure, not a delta: the caller knows what it holds today).
   */
  changePaidAmount(amount: string): { paidDelta: string; carryOver: string } {
    if (!this.props.paidAt) throw new StatementNotPaidError();
    const paying = toMoney(amount);
    if (paying.lessThanOrEqualTo(0)) throw new InvalidPaymentAmountError();
    if (paying.greaterThan(toMoney(this.props.amount))) throw new PaymentExceedsRemainingError();
    const paidDelta = subtractMoney(amount, this.props.paidAmount);
    this.props.paidAmount = moneyToString(amount);
    return { paidDelta, carryOver: subtractMoney(this.props.amount, amount) };
  }

  /**
   * Reconcile this period against what its movements actually say.
   *
   * Replaces the periods's own figure with `recomputedAmount` — the sum of the
   * transactions that fall inside the period's date window, recomputed by the
   * caller. This is the ONLY way a settled period's frozen amount changes: the
   * old manual "correct the amount" typed a number in by hand, which could agree
   * with nothing.
   *
   * A settled period stays settled: `paidAmount` follows the new total, so the
   * payment movement can be updated to match (the caller does that, inside the
   * same database transaction). The returned delta is what the payment must
   * change by — positive when the period turned out bigger than what was paid —
   * and it is what the account's `creditUsed` has to be corrected by too, since
   * editing a transaction of an already-paid period deliberately leaves the pool
   * alone at edit time.
   *
   * For an unsettled period this only fixes the stored figure: its amount is the
   * live sum anyway, so nothing else moves.
   *
   * A period settled with a SHORTFALL (one that carried its leftover forward) is
   * the third case: what was paid is a historical fact and must not be rewritten,
   * so the recomputation moves the CARRY-OVER instead — `carryOverDelta` is what
   * the successor period has to change by, and the payment movement and the credit
   * pool are both left alone (nothing extra was ever released).
   */
  syncAmount(recomputedAmount: string): {
    previousPaidAmount: string;
    paidDelta: string;
    carryOverDelta: string;
  } {
    const previousPaidAmount = this.paidAmount;
    const previousAmount = this.amount;
    this.props.amount = moneyToString(recomputedAmount);
    const zero = moneyToString("0");
    if (!this.props.paidAt) {
      return { previousPaidAmount, paidDelta: zero, carryOverDelta: zero };
    }
    if (this.props.carriedToId) {
      return {
        previousPaidAmount,
        paidDelta: zero,
        carryOverDelta: subtractMoney(recomputedAmount, previousAmount),
      };
    }
    this.props.paidAmount = moneyToString(recomputedAmount);
    return {
      previousPaidAmount,
      paidDelta: subtractMoney(this.props.paidAmount, previousPaidAmount),
      carryOverDelta: zero,
    };
  }
}
