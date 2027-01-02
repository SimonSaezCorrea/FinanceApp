import { describe, expect, it } from "vitest";

import {
  CreditStatement,
  type CreditStatementProps,
} from "../../../../../src/domains/credit-statement/domain/credit-statement.aggregate";

/** Closed on 5 March; each case says how it was settled. */
function statement(overrides: Partial<CreditStatementProps> = {}): CreditStatement {
  return CreditStatement.fromPersistence({
    id: "s1",
    accountId: "a1",
    periodStart: new Date("2026-02-01"),
    closedAt: new Date("2026-03-05"),
    dueDate: new Date("2026-03-20"),
    paidAt: null,
    amount: "0",
    paidAmount: "0",
    carriedOverAmount: "0",
    prepaidAmount: "0",
    carriedToId: null,
    paidFromAccountId: null,
    paidTransactionId: null,
    currency: "CLP",
    transferredAt: null,
    transferredAmount: null,
    transferTransactionId: null,
    settlementTransactionId: null,
    transferredToId: null,
    createdAt: new Date("2026-02-01"),
    updatedAt: new Date("2026-02-01"),
    ...overrides,
  });
}

const paidInFull = {
  paidAt: new Date("2026-03-20"),
  amount: "1000",
  paidAmount: "1000",
  paidFromAccountId: "src",
  paidTransactionId: "t1",
};

describe("correcting a closed statement (spec 045, R7)", () => {
  it("moves the payment of one paid in full", () => {
    const s = statement(paidInFull);
    expect(s.settlement).toBe("FULL");
    const moved = s.correctTotal("1500");
    expect(Number(moved.paidDelta)).toBe(500);
    expect(Number(moved.carryOverDelta)).toBe(0);
    expect(Number(s.paidAmount)).toBe(1500);
    expect(Number(s.amount)).toBe(1500);
  });

  it("moves what was carried forward, never the payment, of one paid short", () => {
    const s = statement({ ...paidInFull, paidAmount: "400", carriedToId: "s2" });
    expect(s.settlement).toBe("SHORT");
    const moved = s.correctTotal("1500");
    expect(Number(moved.paidDelta)).toBe(0);
    expect(Number(moved.carryOverDelta)).toBe(500);
    expect(Number(s.paidAmount)).toBe(400);
  });

  it("refuses a total below what was paid, and a payment of nothing", () => {
    const short = statement({ ...paidInFull, paidAmount: "400", carriedToId: "s2" });
    expect(() => short.correctTotal("399")).toThrow(
      expect.objectContaining({ code: "STATEMENT_CORRECTION_TOO_LOW" }),
    );
    expect(() => statement(paidInFull).correctTotal("0")).toThrow(
      expect.objectContaining({ code: "STATEMENT_CORRECTION_TOO_LOW" }),
    );
  });

  it("moves nothing on an unpaid one: its total is live", () => {
    const s = statement();
    expect(s.settlement).toBe("UNPAID");
    expect(Number(s.correctTotal("1500").paidDelta)).toBe(0);
  });

  it("tells an imported payment apart: there is no movement to follow", () => {
    expect(
      statement({ paidAt: new Date("2026-03-20"), amount: "1000", paidAmount: "1000" }).settlement,
    ).toBe("IMPORTED");
  });
});

describe("the automatic payment on the statement (spec 045)", () => {
  it("does not pay itself again once its payment is undone", () => {
    const s = statement({ ...paidInFull, autoPaid: true });
    s.undoPayment("CLP");
    expect(s.autoPaid).toBe(false);
    expect(s.autoPayMode).toBe("EXCLUDED");
  });

  it("can be left out and put back while it is unpaid, forgetting the last failure", () => {
    const s = statement({ autoPayError: "PREPAID_INSUFFICIENT_BALANCE" });
    s.setAutomatic(false);
    expect(s.autoPayMode).toBe("EXCLUDED");
    expect(s.autoPayError).toBeNull();
    s.setAutomatic(true);
    expect(s.autoPayMode).toBe("INCLUDED");
    expect(() => statement(paidInFull).setAutomatic(false)).toThrow();
  });
});
