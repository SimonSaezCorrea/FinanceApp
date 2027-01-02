import { describe, expect, it } from "vitest";

import {
  autoPaymentDate,
  autoPayStatus,
  isDueDay,
} from "../../../../../src/domains/credit-statement/domain/auto-pay";

// The end of 5 August in Chile (UTC-4): already the 6th in UTC.
const dueDate = new Date("2026-08-06T03:59:59.999Z");
const statement = {
  closedAt: new Date("2026-07-23T03:59:59.999Z"),
  paidAt: null,
  transferredAt: null,
  dueDate,
  currency: "CLP",
  autoPayMode: null,
};
const config = { fromAccountId: "a1", since: new Date("2026-07-01T12:00:00Z") };

describe("automatic payment rules (spec 045)", () => {
  it("is due on its calendar day in Chile, not when its last instant passes", () => {
    expect(isDueDay(dueDate, new Date("2026-08-05T03:59:00Z"))).toBe(false);
    expect(isDueDay(dueDate, new Date("2026-08-05T13:20:00Z"))).toBe(true);
    expect(isDueDay(dueDate, new Date("2026-08-09T13:20:00Z"))).toBe(true);
  });

  it("dates the payment that day, already past when the first run comes", () => {
    expect(autoPaymentDate(dueDate).toISOString()).toBe("2026-08-05T12:00:00.000Z");
  });

  it("says what will happen with each statement", () => {
    expect(autoPayStatus(statement, config, "CLP")).toBe("SCHEDULED");
    expect(autoPayStatus(statement, null, "CLP")).toBeNull();
    expect(autoPayStatus({ ...statement, closedAt: null }, config, "CLP")).toBeNull();
    expect(autoPayStatus({ ...statement, paidAt: dueDate }, config, "CLP")).toBeNull();
    expect(autoPayStatus({ ...statement, dueDate: null }, config, "CLP")).toBeNull();
    expect(autoPayStatus({ ...statement, currency: "USD" }, config, "CLP")).toBe("OTHER_CURRENCY");
    expect(autoPayStatus({ ...statement, autoPayMode: "EXCLUDED" }, config, "CLP")).toBe(
      "EXCLUDED",
    );
    expect(autoPayStatus(statement, { ...config, fromAccountId: null }, "CLP")).toBe("NO_SOURCE");
  });

  it("leaves what was due before turning it on, unless the person put it back", () => {
    const later = { ...config, since: new Date("2026-08-06T12:00:00Z") };
    expect(autoPayStatus(statement, later, "CLP")).toBe("NOT_COVERED");
    expect(autoPayStatus({ ...statement, autoPayMode: "INCLUDED" }, later, "CLP")).toBe(
      "SCHEDULED",
    );
    // Turned on that very day: it still pays itself.
    const sameDay = { ...config, since: new Date("2026-08-05T22:00:00Z") };
    expect(autoPayStatus(statement, sameDay, "CLP")).toBe("SCHEDULED");
  });
});
