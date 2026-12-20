import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { I18nextProvider } from "react-i18next";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";

import i18n from "../../../i18n";
import { accountsApi } from "../api/accountsApi";
import { AccountsRoute } from "./AccountsRoute";

// A wide page: the list sits beside the chosen account's pane.
vi.mock("../../../shared/lib/useElementWidth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../../shared/lib/useElementWidth")>()),
  useElementWidth: () => [() => {}, 1200],
}));
vi.mock("../../exchange-rates/api/exchangeRatesApi", () => ({
  exchangeRatesApi: { list: vi.fn(async () => ({ items: [], latest: { USD: null, CLF: null } })) },
}));
vi.mock("../api/accountsApi", () => ({ accountsApi: { list: vi.fn(), create: vi.fn() } }));
vi.mock("../../transactions/api/transactionsApi", () => ({
  transactionsApi: {
    list: vi.fn(async () => ({
      items: [
        {
          id: "t1",
          type: "EXPENSE",
          amount: "42180",
          description: "Jumbo",
          occurredAt: "2026-12-12T12:00:00.000Z",
        },
      ],
      nextCursor: null,
    })),
  },
}));
vi.mock("../../auth/hooks/useAuth", () => ({
  useAuth: () => ({ user: { name: "Test", preferredCurrency: "CLP", extraCurrencies: [] } }),
}));

const account = {
  id: "a1",
  name: "Checking",
  type: "CHECKING" as const,
  status: "ACTIVE" as const,
  currency: "CLP",
  institution: null,
  institutionId: null,
  institutionName: null,
  accountNumber: null,
  accountAlias: null,
  initialBalance: "1000.0000",
  overdraftLimit: "0",
  balanceCeiling: null,
  currentBalance: "1240.5000",
  creditLimit: "0.0000",
  creditUsed: "0",
  creditPools: [],
  billingCycleDay: null,
  billingCycleType: "BUSINESS_DAY" as const,
  paymentMethod: "MANUAL" as const,
  paymentDueDay: null,
  paymentDueCycleType: "BUSINESS_DAY" as const,
  minimumPaymentPercent: null,
  balanceSeries: Array.from({ length: 30 }, () => "1240.5000"),
  balanceChangePct: "0.0",
  cards: [],
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

describe("AccountsRoute, wide", () => {
  it("shows the first account's pane beside the list and swaps it on selection", async () => {
    vi.mocked(accountsApi.list).mockResolvedValue([
      { ...account, id: "a1", name: "Checking" },
      { ...account, id: "a2", name: "Savings", type: "SAVINGS" as const },
    ]);
    render(
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <I18nextProvider i18n={i18n}>
          <MemoryRouter>
            <AccountsRoute />
          </MemoryRouter>
        </I18nextProvider>
      </QueryClientProvider>,
    );
    expect(await screen.findByRole("heading", { name: "Checking" })).toBeTruthy();
    expect(await screen.findByText("Jumbo")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Abrir cuenta" }).getAttribute("href")).toBe(
      "/accounts/a1",
    );

    fireEvent.click(screen.getByRole("button", { name: /Savings/ }));
    expect(await screen.findByRole("heading", { name: "Savings" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Abrir cuenta" }).getAttribute("href")).toBe(
      "/accounts/a2",
    );
  });
});
