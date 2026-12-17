import { describe, expect, it } from "vitest";

import type { recurring } from "@finance/contracts";

import { monthShares, sharePercent } from "./recurringMetrics";

const make = (
  id: string,
  amount: string,
  frequency: recurring.RecurrenceFrequency,
  currency = "CLP",
  status: recurring.RecurringExpense["status"] = "ACTIVE",
) => ({ id, amount, frequency, currency, status }) as recurring.RecurringExpense;

describe("monthShares", () => {
  it("weighs each running series against its own currency's monthly total", () => {
    const shares = monthShares([
      make("claro", "10000", "MONTHLY"),
      make("annual", "30000", "YEARLY"),
      make("usd", "50", "YEARLY", "USD"),
    ]);
    expect(shares.get("claro")).toBeCloseTo(80, 0);
    expect(shares.get("annual")).toBeCloseTo(20, 0);
    expect(shares.get("usd")).toBe(100);
  });

  it("leaves paused and finished series out of the weights", () => {
    const shares = monthShares([
      make("a", "1000", "MONTHLY"),
      make("p", "9000", "MONTHLY", "CLP", "PAUSED"),
      make("f", "9000", "MONTHLY", "CLP", "FINISHED"),
    ]);
    expect(shares.get("a")).toBe(100);
    expect(shares.has("p")).toBe(false);
    expect(shares.has("f")).toBe(false);
  });
});

describe("sharePercent", () => {
  it("never prints 0% for something that weighs", () => {
    expect(sharePercent(0.2)).toBe(1);
    expect(sharePercent(68.7)).toBe(69);
    expect(sharePercent(0)).toBe(0);
  });
});
