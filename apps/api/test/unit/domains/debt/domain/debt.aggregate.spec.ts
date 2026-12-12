import { describe, expect, it } from "vitest";

import { Debt } from "../../../../../src/domains/debt/domain/debt.aggregate";
import {
  AllInstallmentsPaidError,
  DebtAlreadySettledError,
  DebtNotSettledError,
  DebtNotWrittenOffError,
  DebtPaymentExceedsPendingError,
  DebtTotalBelowPaidError,
  DebtWrittenOffError,
  InvalidDebtPaymentAmountError,
  NoPaymentsToUndoError,
  TotalInstallmentsBelowPaidError,
} from "../../../../../src/domains/debt/domain/errors";

function makeDebt(overrides: Partial<Parameters<typeof Debt.fromPersistence>[0]> = {}) {
  return Debt.fromPersistence({
    id: "d1",
    userId: "u1",
    direction: "YOU_OWE",
    counterparty: "Acme Corp",
    principal: "1240.5",
    currency: "USD",
    openedAt: new Date("2026-01-01T00:00:00Z"),
    dueAt: new Date("2026-03-01T00:00:00Z"),
    interestApr: "5.25",
    title: null,
    notes: null,
    settledAt: null,
    totalInstallments: 3,
    paidInstallments: 0,
    installmentAmount: null,
    frequency: "MONTHLY",
    frequencyInterval: 1,
    paymentAccountId: null,
    lastPaymentTransactionId: null,
    lastPaymentAccountId: null,
    lastPaymentAmount: null,
    paidAmount: null,
    writtenOffAt: null,
    createdAt: new Date("2026-01-01T00:00:00Z"),
    updatedAt: new Date("2026-01-02T00:00:00Z"),
    ...overrides,
  });
}

describe("Debt.planCreation", () => {
  it("plans a brand-new debt with settledAt/paidInstallments reset", () => {
    const planned = Debt.planCreation({
      direction: "YOU_OWE",
      counterparty: "Acme Corp",
      principal: "1240.5",
      currency: "USD",
      openedAt: new Date("2026-01-01T00:00:00Z"),
      totalInstallments: 1,
      frequency: "MONTHLY",
      frequencyInterval: 1,
    });
    expect(planned.settledAt).toBeNull();
    expect(planned.paidInstallments).toBe(0);
    expect(planned.dueAt).toBeNull();
    expect(planned.notes).toBeNull();
  });
});

describe("Debt.toContract", () => {
  it("maps money as fixed decimal strings and dates as ISO", () => {
    const debt = makeDebt();
    expect(debt.toContract()).toEqual({
      id: "d1",
      direction: "YOU_OWE",
      counterparty: "Acme Corp",
      principal: "1240.5000",
      currency: "USD",
      openedAt: "2026-01-01T00:00:00.000Z",
      dueAt: "2026-03-01T00:00:00.000Z",
      interestApr: "5.2500",
      title: null,
      notes: null,
      settledAt: null,
      totalInstallments: 3,
      paidInstallments: 0,
      installmentAmount: null,
      frequency: "MONTHLY",
      frequencyInterval: 1,
      paymentAccountId: null,
      lastPaymentTransactionId: null,
      lastPaymentAccountId: null,
      lastPaymentAmount: null,
      paidAmount: "0.0000",
      writtenOffAt: null,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-02T00:00:00.000Z",
    });
  });
});

describe("Debt.nextInstallmentAmount / pendingAmount", () => {
  it("splits principal evenly when no installmentAmount was declared", () => {
    const debt = makeDebt({ principal: "1200", totalInstallments: 3, paidInstallments: 0 });
    expect(debt.nextInstallmentAmount()).toBe("400.0000");
    expect(debt.pendingAmount()).toBe("1200.0000");
  });

  it("uses the declared installmentAmount over an even split", () => {
    const debt = makeDebt({
      principal: "1200",
      totalInstallments: 3,
      installmentAmount: "500",
      paidInstallments: 1,
    });
    expect(debt.nextInstallmentAmount()).toBe("500.0000");
    // Two of three remain, at 500 each.
    expect(debt.pendingAmount()).toBe("1000.0000");
  });

  it("charges whole pesos, the last instalment absorbing the remainder", () => {
    const at = (paidInstallments: number) =>
      makeDebt({ principal: "64990", currency: "CLP", totalInstallments: 3, paidInstallments });
    expect(at(0).nextInstallmentAmount()).toBe("21663.0000");
    expect(at(1).nextInstallmentAmount()).toBe("21663.0000");
    expect(at(2).nextInstallmentAmount()).toBe("21664.0000");
    // Settling after one payment owes exactly what's left of the 64.990.
    expect(at(1).pendingAmount()).toBe("43327.0000");
    expect(at(3).pendingAmount()).toBe("0.0000");
  });

  it("is the full principal for a single-payment debt", () => {
    const debt = makeDebt({ principal: "45000", totalInstallments: 1, paidInstallments: 0 });
    expect(debt.pendingAmount()).toBe("45000.0000");
  });
});

describe("Debt payment date", () => {
  const paidOn = new Date("2026-01-10T00:00:00.000Z");

  it("settle() stamps settledAt with the date it is given", () => {
    const debt = makeDebt();
    debt.settle({ transactionId: "tx1", accountId: "acc1", amount: debt.pendingAmount() }, paidOn);
    expect(debt.toContract().settledAt).toBe(paidOn.toISOString());
  });

  it("a payment that covers everything settles the debt on the given date", () => {
    const debt = makeDebt({ totalInstallments: 1, paidInstallments: 0 });
    debt.registerPayment(
      { transactionId: "tx1", accountId: "acc1", amount: debt.pendingAmount() },
      paidOn,
    );
    expect(debt.toContract().settledAt).toBe(paidOn.toISOString());
  });

  it("defaults to now when no date is given", () => {
    const before = Date.now();
    const debt = makeDebt();
    debt.settle();
    expect(new Date(debt.toContract().settledAt!).getTime()).toBeGreaterThanOrEqual(before);
  });
});

describe("Debt payment record round-trip", () => {
  it("settle() records the payment; unsettle() returns and clears it", () => {
    const debt = makeDebt();
    debt.settle({ transactionId: "tx1", accountId: "acc1", amount: "1240.5000" });
    expect(debt.toContract().lastPaymentTransactionId).toBe("tx1");

    const reversed = debt.unsettle();
    expect(reversed).toEqual({ transactionId: "tx1", accountId: "acc1", amount: "1240.5000" });
    expect(debt.toContract().lastPaymentTransactionId).toBeNull();
  });

  it("registerPayment() records the payment; undoPayment() returns and clears it", () => {
    const debt = makeDebt({ totalInstallments: 3, paidInstallments: 0 });
    debt.registerPayment({ transactionId: "tx1", accountId: "acc1", amount: "400.0000" });
    expect(debt.toContract().lastPaymentAmount).toBe("400.0000");

    const reversed = debt.undoPayment();
    expect(reversed).toEqual({ transactionId: "tx1", accountId: "acc1", amount: "400.0000" });
    expect(debt.toContract().lastPaymentAmount).toBeNull();
  });

  it("undoPayment()/unsettle() return null when nothing was recorded (a payment from before this feature)", () => {
    const settled = makeDebt({ settledAt: new Date("2026-02-01T00:00:00Z") });
    expect(settled.unsettle()).toBeNull();

    const withInstallments = makeDebt({ totalInstallments: 3, paidInstallments: 2 });
    expect(withInstallments.undoPayment()).toBeNull();
  });
});

describe("Debt.applyUpdate", () => {
  it("patches only the provided scalar fields", () => {
    const debt = makeDebt();
    debt.applyUpdate({ counterparty: "New name", notes: "note" });
    expect(debt.toContract().counterparty).toBe("New name");
    expect(debt.toContract().notes).toBe("note");
    expect(debt.toContract().principal).toBe("1240.5000");
  });

  // T047: a schedule can shrink, but never past what already happened —
  // otherwise `paidInstallments > totalInstallments` becomes representable.
  it("throws TotalInstallmentsBelowPaidError when the new total is below what's already paid", () => {
    const debt = makeDebt({ totalInstallments: 12, paidInstallments: 5 });
    expect(() => debt.applyUpdate({ totalInstallments: 4 })).toThrow(
      TotalInstallmentsBelowPaidError,
    );
  });

  it("allows a new total that still covers what's already paid", () => {
    const debt = makeDebt({ totalInstallments: 12, paidInstallments: 5 });
    debt.applyUpdate({ totalInstallments: 5 });
    expect(debt.totalInstallments).toBe(5);
  });
});

describe("Debt.settle", () => {
  // T045: replaces the old "no guard against re-settling" behavior — a
  // reservation-based retry no longer needs it, and re-settling silently was
  // itself a bug: a legitimate second click on an already-settled debt used
  // to move settledAt to a fresh timestamp every time.
  it("marks a not-yet-settled debt settled", () => {
    const debt = makeDebt();
    debt.settle();
    expect(debt.settledAt).not.toBeNull();
  });

  it("throws DebtAlreadySettledError on a debt that is already settled", () => {
    const debt = makeDebt({ settledAt: new Date("2026-02-01T00:00:00Z") });
    expect(() => debt.settle()).toThrow(DebtAlreadySettledError);
  });

  it("does not move settledAt when called again on an already-settled debt", () => {
    const settledAt = new Date("2026-02-01T00:00:00Z");
    const debt = makeDebt({ settledAt });
    expect(() => debt.settle()).toThrow(DebtAlreadySettledError);
    expect(debt.settledAt).toEqual(settledAt);
  });
});

describe("Debt.unsettle", () => {
  it("throws DebtNotSettledError when not settled", () => {
    const debt = makeDebt();
    expect(() => debt.unsettle()).toThrow(DebtNotSettledError);
  });

  it("clears settledAt when settled", () => {
    const debt = makeDebt({ settledAt: new Date("2026-02-01T00:00:00Z") });
    debt.unsettle();
    expect(debt.settledAt).toBeNull();
  });
});

describe("Debt.registerPayment", () => {
  it("throws DebtAlreadySettledError when already settled", () => {
    const debt = makeDebt({ settledAt: new Date("2026-02-01T00:00:00Z") });
    expect(() => debt.registerPayment()).toThrow(DebtAlreadySettledError);
  });

  it("throws AllInstallmentsPaidError once the schedule is complete", () => {
    const debt = makeDebt({ totalInstallments: 2, paidInstallments: 2 });
    expect(() => debt.registerPayment()).toThrow(AllInstallmentsPaidError);
  });

  it("increments paidInstallments without settling before the last one", () => {
    const debt = makeDebt({ totalInstallments: 3, paidInstallments: 0 });
    debt.registerPayment();
    expect(debt.paidInstallments).toBe(1);
    expect(debt.settledAt).toBeNull();
  });

  it("auto-settles when the last installment is registered", () => {
    const debt = makeDebt({ totalInstallments: 3, paidInstallments: 2 });
    debt.registerPayment();
    expect(debt.paidInstallments).toBe(3);
    expect(debt.settledAt).not.toBeNull();
  });
});

describe("Debt.undoPayment", () => {
  it("throws NoPaymentsToUndoError when nothing was paid", () => {
    const debt = makeDebt({ paidInstallments: 0 });
    expect(() => debt.undoPayment()).toThrow(NoPaymentsToUndoError);
  });

  it("decrements paidInstallments", () => {
    const debt = makeDebt({ totalInstallments: 3, paidInstallments: 2 });
    debt.undoPayment();
    expect(debt.paidInstallments).toBe(1);
  });

  it("clears settledAt when undoing the payment that had settled it", () => {
    const debt = makeDebt({
      totalInstallments: 3,
      paidInstallments: 3,
      settledAt: new Date("2026-03-01T00:00:00Z"),
    });
    debt.undoPayment();
    expect(debt.paidInstallments).toBe(2);
    expect(debt.settledAt).toBeNull();
  });

  // T046: a debt settled MANUALLY (settle(), not by completing the schedule)
  // is a fact of its own — undoing an unrelated instalment payment must not
  // touch it. Before this fix, undoPayment() cleared settledAt whenever it
  // was non-null, regardless of whether THIS payment was the one that set it.
  it("does NOT clear settledAt when undoing a payment on a debt settled manually while not fully paid", () => {
    const settledAt = new Date("2026-03-01T00:00:00Z");
    const debt = makeDebt({
      totalInstallments: 5,
      paidInstallments: 2,
      settledAt, // settled by hand, e.g. "the counterparty forgave the rest"
    });
    debt.undoPayment();
    expect(debt.paidInstallments).toBe(1);
    expect(debt.settledAt).toEqual(settledAt);
  });
});

describe("Debt — payments for any amount", () => {
  const record = (amount: string) => ({ transactionId: "t", accountId: "a", amount });

  it("leaves the difference pending when the last instalment is paid short", () => {
    const debt = makeDebt({
      principal: "64990",
      currency: "CLP",
      totalInstallments: 3,
      paidInstallments: 0,
    });
    debt.registerPayment(record("21663"));
    debt.registerPayment(record("21663"));
    expect(debt.nextInstallmentAmount()).toBe("21664.0000");
    debt.registerPayment(record("21663"));
    expect(debt.settledAt).toBeNull();
    expect(debt.paidInstallments).toBe(2);
    expect(debt.pendingAmount()).toBe("1.0000");
    expect(debt.nextInstallmentAmount()).toBe("1.0000");
    debt.registerPayment(record("1"));
    expect(debt.settledAt).not.toBeNull();
    expect(debt.paidInstallments).toBe(3);
    expect(debt.toContract().paidAmount).toBe("64990.0000");
  });

  it("an overpayment counts toward the next instalments, never past the total", () => {
    const debt = makeDebt({ principal: "1200", totalInstallments: 3, paidInstallments: 0 });
    debt.registerPayment(record("500"));
    expect(debt.paidInstallments).toBe(1);
    expect(debt.nextInstallmentAmount()).toBe("300.0000");
    expect(() => debt.registerPayment(record("700.01"))).toThrow(DebtPaymentExceedsPendingError);
    expect(() => debt.registerPayment(record("0"))).toThrow(InvalidDebtPaymentAmountError);
  });

  it("undo takes back exactly the recorded amount", () => {
    const debt = makeDebt({ principal: "1200", totalInstallments: 3, paidInstallments: 0 });
    debt.registerPayment(record("350"));
    expect(debt.undoPayment()).toEqual(record("350"));
    expect(debt.toContract().paidAmount).toBe("0.0000");
    expect(debt.paidInstallments).toBe(0);
  });

  it("a debt from before amounts were stored reads its paid amount from the counter", () => {
    const debt = makeDebt({ principal: "1200", totalInstallments: 3, paidInstallments: 2 });
    expect(debt.toContract().paidAmount).toBe("800.0000");
    expect(debt.pendingAmount()).toBe("400.0000");
  });

  it("settle pays everything pending and unsettle reverses it", () => {
    const debt = makeDebt({ principal: "1200", totalInstallments: 3, paidInstallments: 0 });
    debt.registerPayment(record("100"));
    debt.settle(record(debt.pendingAmount()));
    expect(debt.toContract().paidAmount).toBe("1200.0000");
    expect(debt.unsettle()).toEqual(record("1100.0000"));
    expect(debt.toContract().paidAmount).toBe("100.0000");
  });

  it("refuses new terms below what was already paid", () => {
    const debt = makeDebt({ principal: "1200", totalInstallments: 3, paidInstallments: 0 });
    debt.registerPayment(record("900"));
    expect(() => debt.applyUpdate({ principal: "800" })).toThrow(DebtTotalBelowPaidError);
    debt.applyUpdate({ principal: "1800" });
    expect(debt.paidInstallments).toBe(1);
  });
});

describe("Debt — write off", () => {
  it("refuses payments while written off and accepts them again once reinstated", () => {
    const debt = makeDebt({ principal: "1200", totalInstallments: 3, paidInstallments: 1 });
    debt.writeOff();
    expect(debt.toContract().writtenOffAt).not.toBeNull();
    expect(() => debt.writeOff()).toThrow(DebtWrittenOffError);
    expect(() => debt.registerPayment()).toThrow(DebtWrittenOffError);
    expect(() => debt.settle()).toThrow(DebtWrittenOffError);
    expect(debt.toContract().paidAmount).toBe("400.0000");
    debt.reinstate();
    expect(() => debt.reinstate()).toThrow(DebtNotWrittenOffError);
    debt.registerPayment();
    expect(debt.paidInstallments).toBe(2);
  });

  it("a settled debt has nothing to write off", () => {
    const debt = makeDebt({ settledAt: new Date() });
    expect(() => debt.writeOff()).toThrow(DebtAlreadySettledError);
  });
});
