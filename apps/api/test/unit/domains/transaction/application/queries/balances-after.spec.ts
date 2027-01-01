import { describe, expect, it, vi } from "vitest";

import { balancesAfter } from "../../../../../../src/domains/transaction/application/queries/balances-after";

const item = (id: string, bankAccountId: string | null, day: number) => ({
  id,
  bankAccountId,
  occurredAt: `2026-08-0${day}T12:00:00.000Z`,
});

function deps(later: [string, string][]) {
  return {
    // "credit" is a credit card account: the lookup leaves it out.
    balances: { cashBalances: vi.fn(async () => new Map([["a1", "10000"]])) },
    cards: {
      kindsForUser: vi.fn(
        async () =>
          new Map([
            ["cD", "DEBIT" as const],
            ["cC", "CREDIT" as const],
          ]),
      ),
    },
    laterCash: { cashMovedAfter: vi.fn(async () => new Map(later)) },
  };
}

describe("balancesAfter", () => {
  it("undoes from today's balance what moved after each movement", async () => {
    const d = deps([
      ["t3", "0"],
      ["t2", "-1000"],
      ["t1", "500"],
    ]);
    const result = await balancesAfter(d, "u1", [
      item("t3", "a1", 3),
      item("t2", "a1", 2),
      item("t1", "a1", 1),
    ]);
    expect([...result]).toEqual([
      ["t3", "10000.0000"],
      ["t2", "11000.0000"],
      ["t1", "9500.0000"],
    ]);
  });

  it("leaves out a credit card account and a movement without one", async () => {
    const d = deps([["t2", "0"]]);
    const result = await balancesAfter(d, "u1", [
      item("t3", "credit", 3),
      item("t2", "a1", 2),
      item("t1", null, 1),
    ]);
    expect([...result.keys()]).toEqual(["t2"]);
    // Only what can matter is asked for: that account, credit cards as no cash, since that day.
    expect(d.laterCash.cashMovedAfter).toHaveBeenCalledWith("u1", {
      transactionIds: ["t2"],
      accountIds: ["a1"],
      creditCardIds: ["cC"],
      since: new Date("2026-08-02T12:00:00.000Z"),
    });
  });

  it("asks nothing when no movement has an account", async () => {
    const d = deps([]);
    expect((await balancesAfter(d, "u1", [item("t1", null, 1)])).size).toBe(0);
    expect(d.balances.cashBalances).not.toHaveBeenCalled();
  });
});
