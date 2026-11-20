import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { TransactionKpiStrip } from "./TransactionKpiStrip";

vi.mock("../../auth/hooks/useAuth", () => ({
  useAuth: () => ({ user: { preferredCurrency: "CLP", extraCurrencies: ["USD", "CLF"] } }),
}));

const totals = [
  { currency: "CLP", income: "100000", expense: "250000" },
  { currency: "USD", income: "0", expense: "12.5" },
];

describe("TransactionKpiStrip", () => {
  it("shows one currency at a time and switches with its tabs", () => {
    render(<TransactionKpiStrip currencyTotals={totals} />);

    const tabs = screen.getAllByRole("tab").map((tab) => tab.textContent);
    expect(tabs).toEqual(["CLP", "USD", "CLF"]);
    expect(screen.getByRole("tab", { name: "CLP" }).getAttribute("aria-selected")).toBe("true");
    expect(screen.getByRole("tabpanel").textContent).toContain("150.000");

    fireEvent.click(screen.getByRole("tab", { name: "USD" }));
    expect(screen.getByRole("tabpanel").textContent).toContain("12,50");

    fireEvent.click(screen.getByRole("tab", { name: "CLF" }));
    expect(screen.getByRole("tabpanel").textContent).toContain("Sin movimientos");
  });

  it("opens on the first currency with movements when the primary has none", () => {
    render(
      <TransactionKpiStrip currencyTotals={[{ currency: "USD", income: "40", expense: "0" }]} />,
    );
    expect(screen.getByRole("tab", { name: "USD" }).getAttribute("aria-selected")).toBe("true");
  });
});
