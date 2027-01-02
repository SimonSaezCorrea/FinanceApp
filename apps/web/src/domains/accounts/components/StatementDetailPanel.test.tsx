import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { I18nextProvider } from "react-i18next";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { accounts, transactions } from "@finance/contracts";

import i18n from "../../../i18n";
import { transactionsApi } from "../../transactions/api/transactionsApi";
import { accountsApi } from "../api/accountsApi";
import { StatementDetailPanel } from "./StatementDetailPanel";

vi.mock("../api/accountsApi", () => ({
  accountsApi: {
    list: vi.fn(async () => [{ id: "src", name: "Corriente" }]),
    setStatementAutoPay: vi.fn(async () => []),
  },
}));
// The movement form has its own tests; here it only matters that it opens.
vi.mock("../../transactions/components/TransactionCreateModal", () => ({
  TransactionCreateModal: ({ open, forStatement }: { open: boolean; forStatement: unknown }) =>
    open ? <div data-testid="add-missing">{JSON.stringify(forStatement)}</div> : null,
}));

vi.mock("../../transactions/api/transactionsApi", () => ({
  transactionsApi: { list: vi.fn(), summary: vi.fn() },
}));
vi.mock("../../installments/hooks/useInstallments", () => ({
  useInstallments: () => ({ data: [] }),
}));
// The table is its own concern: what matters here is which rows reach it.
vi.mock("../../transactions/components/TransactionTable", () => ({
  TransactionTable: ({ transactions: rows }: { transactions: { description: string }[] }) => (
    <ul>
      {rows.map((r) => (
        <li key={r.description}>{r.description}</li>
      ))}
    </ul>
  ),
}));

const account = {
  id: "a1",
  name: "BCI Crédito",
  currency: "CLP",
  cards: [],
} as unknown as accounts.BankAccount;

const statement = {
  id: "s1",
  accountId: "a1",
  status: "OPEN",
  periodStart: "2026-09-18T00:00:00.000Z",
  closedAt: null,
  paidAt: null,
  dueDate: null,
  nextClosingDate: null,
  amount: "1000",
  paidAmount: "0",
  carriedOverAmount: "0",
  prepaidAmount: "0",
  carriedToId: null,
  remainingAmount: "1000",
  minimumAmount: null,
  breakdown: { purchases: "1000", installments: "0", installmentCount: 0 },
  currency: "CLP",
  transferredAt: null,
  transferredAmount: null,
  transferredToId: null,
  canTransfer: false,
  transferReversal: null,
  paymentReversal: null,
} as unknown as accounts.CreditStatement;

const page = (names: string[], nextCursor: string | null): transactions.TransactionPage =>
  ({ items: names.map((description) => ({ description })), nextCursor }) as never;

function renderPanel(onEditDates = vi.fn(), over: Partial<accounts.CreditStatement> = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <I18nextProvider i18n={i18n}>
        <MemoryRouter>
          <StatementDetailPanel
            account={account}
            statement={{ ...statement, ...over }}
            onOpenChange={vi.fn()}
            onEditDates={onEditDates}
          />
        </MemoryRouter>
      </I18nextProvider>
    </QueryClientProvider>,
  );
  return { onEditDates };
}

describe("StatementDetailPanel — a period's movements, a page at a time", () => {
  beforeEach(async () => {
    await i18n.changeLanguage("es");
    vi.clearAllMocks();
    vi.mocked(transactionsApi.summary).mockResolvedValue({
      total: 3,
      currencyTotals: [],
      categoryIds: [],
    } as never);
  });

  it("loads the first page, then the next one on 'Mostrar más', and says how many are shown", async () => {
    vi.mocked(transactionsApi.list)
      .mockResolvedValueOnce(page(["Uno", "Dos"], "c1"))
      .mockResolvedValueOnce(page(["Tres"], null));
    renderPanel();

    expect(await screen.findByText("Uno")).toBeTruthy();
    expect(screen.queryByText("Tres")).toBeNull();
    expect(await screen.findByText("Mostrando 2 de 3")).toBeTruthy();
    // Always filtered by THIS period, a page at a time.
    expect(transactionsApi.list).toHaveBeenCalledWith(
      expect.objectContaining({ creditStatementId: "s1", limit: expect.any(Number) }),
    );

    fireEvent.click(screen.getByRole("button", { name: "Mostrar más" }));
    expect(await screen.findByText("Tres")).toBeTruthy();
    // Nothing left: the button goes away.
    await waitFor(() => expect(screen.queryByRole("button", { name: "Mostrar más" })).toBeNull());
    expect(transactionsApi.list).toHaveBeenLastCalledWith(
      expect.objectContaining({ cursor: "c1" }),
    );
  });

  it("offers no 'Mostrar más' when everything fits in one page", async () => {
    vi.mocked(transactionsApi.list).mockResolvedValue(page(["Uno"], null));
    renderPanel();
    expect(await screen.findByText("Uno")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Mostrar más" })).toBeNull();
  });

  it("an open period offers 'Editar fechas' but not 'Generar facturación'", async () => {
    vi.mocked(transactionsApi.list).mockResolvedValue(page(["Uno"], null));
    const { onEditDates } = renderPanel();
    expect(await screen.findByText("Uno")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Generar facturación" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Editar fechas" }));
    expect(onEditDates).toHaveBeenCalledWith(statement);
  });
});

describe("StatementDetailPanel — paying itself and matching with the bank (spec 045)", () => {
  const closed = {
    status: "PENDING",
    closedAt: "2026-10-04T12:00:00.000Z",
    dueDate: "2026-10-20T12:00:00.000Z",
  } as const;
  const autoPay = { status: "SCHEDULED", date: "2999-10-20", fromAccountId: "src", error: null };

  beforeEach(async () => {
    await i18n.changeLanguage("es");
    vi.clearAllMocks();
    vi.mocked(transactionsApi.list).mockResolvedValue(page([], null));
    vi.mocked(transactionsApi.summary).mockResolvedValue({
      total: 0,
      currencyTotals: [],
      categoryIds: [],
    });
  });

  it("says when and from where it pays itself, and lets the person leave it out", async () => {
    renderPanel(vi.fn(), { ...closed, autoPay } as never);
    expect(await screen.findByText(/Se paga sola el .* desde Corriente/)).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: i18n.t("accounts.autoPay.exclude") }));
    await waitFor(() =>
      expect(accountsApi.setStatementAutoPay).toHaveBeenCalledWith("a1", "s1", {
        automatic: false,
      }),
    );
  });

  it("offers to put back one left out, and explains a failed attempt", () => {
    renderPanel(vi.fn(), { ...closed, autoPay: { ...autoPay, status: "EXCLUDED" } } as never);
    expect(screen.getByRole("button", { name: i18n.t("accounts.autoPay.include") })).toBeDefined();

    renderPanel(vi.fn(), {
      ...closed,
      autoPay: { ...autoPay, error: "AUTOPAY_SOURCE_INACTIVE" },
    } as never);
    expect(screen.getByText(/La cuenta de origen está inactiva/)).toBeDefined();
  });

  it("compares with the bank's figure without saving it, and opens the form for what is missing", () => {
    renderPanel(vi.fn(), closed);
    fireEvent.click(screen.getByRole("button", { name: i18n.t("accounts.reconcile.title") }));
    const field = screen.getByLabelText(new RegExp(i18n.t("accounts.reconcile.label").slice(1)));
    fireEvent.change(field, { target: { value: "1500" } });
    expect(screen.getByText(/Faltan \$500 por anotar/)).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: i18n.t("accounts.reconcile.add") }));
    expect(screen.getByTestId("add-missing").textContent).toContain('"id":"s1"');

    fireEvent.change(field, { target: { value: "900" } });
    expect(screen.getByText(/Sobran \$100/)).toBeDefined();
    fireEvent.change(field, { target: { value: "1000" } });
    expect(screen.getByText(i18n.t("accounts.reconcile.even"))).toBeDefined();
  });
});
