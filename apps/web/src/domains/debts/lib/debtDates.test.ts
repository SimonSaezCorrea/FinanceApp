import { describe, expect, it } from "vitest";

import { localDateInput, localDay, startOfLocalDay } from "./debtDates";

describe("debt dates", () => {
  it("formats a date by its local calendar day", () => {
    expect(localDateInput(new Date(2026, 0, 5, 23, 30))).toBe("2026-01-05");
  });

  it("round-trips a day through its start-of-day instant", () => {
    expect(localDay(startOfLocalDay("2026-03-09"))).toBe("2026-03-09");
  });

  it("keeps the evening of a day on that day", () => {
    expect(localDay(new Date(2026, 5, 20, 22, 45).toISOString())).toBe("2026-06-20");
  });
});
