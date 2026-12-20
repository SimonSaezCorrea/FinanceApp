import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { I18nextProvider } from "react-i18next";
import { MemoryRouter } from "react-router";
import { beforeAll, describe, expect, it, vi } from "vitest";

import i18n from "../../../i18n";
import { ImportRoute } from "./ImportRoute";

// A wide page: the accounts list sits beside the chosen account's actions.
vi.mock("../../../shared/lib/useElementWidth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../../shared/lib/useElementWidth")>()),
  useElementWidth: () => [() => {}, 1100],
}));
vi.mock("../../accounts/api/accountsApi", () => ({
  accountsApi: {
    list: vi.fn(async () => [
      {
        id: "acc-bci",
        name: "BCI",
        type: "CHECKING",
        currency: "CLP",
        institution: "BCI",
        cards: [],
      },
      {
        id: "acc-rut",
        name: "Cuenta RUT",
        type: "SIGHT",
        currency: "CLP",
        institution: "BancoEstado",
        cards: [],
      },
    ]),
  },
}));
vi.mock("../../transactions/api/transactionsApi", () => ({
  transactionsApi: {
    list: vi.fn(async () => ({
      items: [{ id: "t1", occurredAt: "2026-12-12T12:00:00.000Z" }],
      nextCursor: null,
    })),
    summary: vi.fn(async () => ({ total: 214, currencyTotals: [], categories: [] })),
  },
}));
vi.mock("../../reference/hooks/useAllowedCurrencies", () => ({
  useAllowedCurrencies: () => [{ code: "CLP", name: "Peso chileno" }],
}));

describe("ImportRoute, wide", () => {
  beforeAll(async () => {
    await i18n.changeLanguage("es");
  });

  it("shows the first account's actions beside the list, with its last movement", async () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <I18nextProvider i18n={i18n}>
          <MemoryRouter>
            <ImportRoute />
          </MemoryRouter>
        </I18nextProvider>
      </QueryClientProvider>,
    );
    expect(await screen.findByRole("heading", { name: "BCI" })).toBeTruthy();
    expect(await screen.findByText(/Último movimiento: 12 dic/)).toBeTruthy();
    expect(screen.getByText("214 movimientos")).toBeTruthy();
    expect(screen.getByRole("button", { name: /Importar cartola del banco/ })).toBeTruthy();

    // Another row swaps the pane; "Todas las cuentas" offers only the template.
    fireEvent.click(screen.getByRole("button", { name: /Todas las cuentas/ }));
    expect(await screen.findByRole("heading", { name: "Todas las cuentas" })).toBeTruthy();
    const pane = screen.getByRole("heading", { name: "Todas las cuentas" }).closest("section")!;
    expect(within(pane).queryByRole("button", { name: /Importar cartola del banco/ })).toBeNull();
    expect(within(pane).getByRole("button", { name: /Subir plantilla/ })).toBeTruthy();
  });
});
