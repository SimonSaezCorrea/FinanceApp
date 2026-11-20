import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import type { accounts, customFields } from "@finance/contracts";

import { TransactionFiltersBar } from "./TransactionFiltersBar";
import type { TransactionViewFilters } from "../lib/transactionMetrics";

vi.mock("../../reference/hooks/useCategoryCatalog", () => ({
  useCategoryCatalog: () => ({ nameOf: (id: string) => (id === "cat-1" ? "Comida" : null) }),
}));

const account = {
  id: "acc-1",
  name: "MACH",
  status: "ACTIVE",
  cards: [],
} as unknown as accounts.BankAccount;

const field = {
  id: "f-1",
  name: "Transferido",
  type: "BOOLEAN",
  options: [],
} as unknown as customFields.CustomField;

function renderBar(
  filters: Partial<TransactionViewFilters>,
  extra: Partial<React.ComponentProps<typeof TransactionFiltersBar>> = {},
) {
  const onChange = vi.fn();
  const onFieldFilterChange = vi.fn();
  render(
    <QueryClientProvider client={new QueryClient()}>
      <TransactionFiltersBar
        filters={{ categoryId: "", showInactiveAccounts: false, ...filters }}
        onChange={onChange}
        accounts={[account]}
        categoryIds={["cat-1"]}
        fields={[field]}
        fieldFilter={undefined}
        onFieldFilterChange={onFieldFilterChange}
        total={12}
        typeSwitch={null}
        selecting={false}
        onToggleSelecting={vi.fn()}
        {...extra}
      />
    </QueryClientProvider>,
  );
  return { onChange, onFieldFilterChange };
}

describe("TransactionFiltersBar", () => {
  it("keeps the bar to dates, Filtros and Seleccionar when nothing is filtered", () => {
    renderBar({});
    expect(screen.getByRole("button", { name: "Filtros" })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Seleccionar/ })).toBeTruthy();
    expect(screen.queryByText("Limpiar filtros")).toBeNull();
  });

  it("shows each active filter as a chip that removes only itself", () => {
    const { onChange, onFieldFilterChange } = renderBar(
      { bankAccountId: "acc-1", categoryId: "cat-1" },
      { fieldFilter: { fieldId: "f-1", mode: "value", value: "false" } },
    );

    expect(screen.getByRole("button", { name: "Filtros · 3 filtros activos" })).toBeTruthy();
    expect(screen.getByText("MACH")).toBeTruthy();
    expect(screen.getByText("Comida")).toBeTruthy();
    expect(screen.getByText("Transferido: No")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Quitar filtro: Comida" }));
    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ bankAccountId: "acc-1", categoryId: "" }),
    );

    fireEvent.click(screen.getByRole("button", { name: "Quitar filtro: Transferido: No" }));
    expect(onFieldFilterChange).toHaveBeenLastCalledWith(undefined);
  });

  it("clears every filter but keeps the dates", () => {
    const { onChange, onFieldFilterChange } = renderBar(
      { bankAccountId: "acc-1", from: "2026-11-01", to: "2026-11-30" },
      { fieldFilter: { fieldId: "f-1", mode: "empty" } },
    );
    fireEvent.click(screen.getByText("Limpiar filtros"));
    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({
        bankAccountId: undefined,
        categoryId: "",
        from: "2026-11-01",
        to: "2026-11-30",
      }),
    );
    expect(onFieldFilterChange).toHaveBeenLastCalledWith(undefined);
  });
});
