import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { I18nextProvider } from "react-i18next";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { reference } from "@finance/contracts";

import i18n from "../../../i18n";
import { AuthProvider } from "../../auth/hooks/useAuth";
import { referenceApi } from "../../reference/api/referenceApi";
import { categoriesApi } from "../api/categoriesApi";
import { CategoriesRoute } from "./CategoriesRoute";

vi.mock("../api/categoriesApi", () => ({
  categoriesApi: {
    create: vi.fn(),
    update: vi.fn(),
    remove: vi.fn(),
    impact: vi.fn(),
    preference: vi.fn(),
  },
}));
vi.mock("../../reference/api/referenceApi", () => ({
  referenceApi: { categories: vi.fn() },
}));
vi.mock("@finance/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@finance/client")>()),
  authApi: { me: vi.fn().mockRejectedValue(new Error("not signed in")), logout: vi.fn() },
}));

const catalogueRow: reference.Category = {
  id: "019a0000-0000-7000-8000-0000000000a1",
  code: "SUPERMARKET",
  kind: "EXPENSE",
  isSystem: false,
  sortOrder: 1,
};
const own: reference.Category = {
  id: "019a0000-0000-7000-8000-0000000000b1",
  code: null,
  kind: "EXPENSE",
  isSystem: false,
  sortOrder: 0,
  name: "Mascota",
  icon: "paw-print",
  isCustom: true,
  usageCount: 3,
};

function renderRoute() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <I18nextProvider i18n={i18n}>
        <AuthProvider>
          <MemoryRouter>
            <CategoriesRoute />
          </MemoryRouter>
        </AuthProvider>
      </I18nextProvider>
    </QueryClientProvider>,
  );
}

describe("CategoriesRoute (specs/044)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    void i18n.changeLanguage("es");
  });

  it("lists the person's own categories with their use, and the catalogue without actions", async () => {
    vi.mocked(referenceApi.categories).mockResolvedValue([catalogueRow, own]);
    renderRoute();
    expect(await screen.findByText("Mascota")).toBeTruthy();
    expect(screen.getByText(/3 registros/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Editar Mascota" })).toBeTruthy();
    // The catalogue is listed open: no edit/delete, but it can be hidden or retyped.
    expect(await screen.findByText("Supermercado")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Editar Supermercado" })).toBeNull();
    expect(screen.getByRole("button", { name: "Ocultar Supermercado" })).toBeTruthy();
  });

  it("hides a catalogue category and lists it apart to show it again", async () => {
    vi.mocked(referenceApi.categories).mockResolvedValue([catalogueRow]);
    vi.mocked(categoriesApi.preference).mockResolvedValue({ ...catalogueRow, hidden: true });
    renderRoute();
    fireEvent.click(await screen.findByRole("button", { name: "Ocultar Supermercado" }));
    await waitFor(() =>
      expect(categoriesApi.preference).toHaveBeenCalledWith(catalogueRow.id, { hidden: true }),
    );
  });

  it("lists automatic categories like the rest, so they can be hidden", async () => {
    vi.mocked(referenceApi.categories).mockResolvedValue([
      {
        id: "019a0000-0000-7000-8000-0000000000c1",
        code: "SAVINGS",
        kind: "BOTH",
        isSystem: true,
        sortOrder: 9,
      },
    ]);
    renderRoute();
    expect(await screen.findByText("Ahorro")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Ocultar Ahorro" })).toBeTruthy();
  });

  it("lists alphabetically in one table", async () => {
    vi.mocked(referenceApi.categories).mockResolvedValue([catalogueRow, own]);
    renderRoute();
    await screen.findByText("Mascota");
    const names = screen
      .getAllByRole("row")
      .slice(1)
      .map((r) => r.querySelector("td:nth-child(3) span")?.textContent);
    expect(names).toEqual(["Mascota", "Supermercado"]);
  });

  it("filters by tab and shows hidden ones apart", async () => {
    vi.mocked(referenceApi.categories).mockResolvedValue([
      catalogueRow,
      {
        ...catalogueRow,
        id: "019a0000-0000-7000-8000-0000000000a2",
        code: "SALARY",
        kind: "INCOME",
      },
      {
        ...catalogueRow,
        id: "019a0000-0000-7000-8000-0000000000a3",
        code: "TRANSPORT",
        hidden: true,
      },
    ]);
    renderRoute();
    await screen.findByText("Supermercado");
    expect(screen.queryByText("Transporte")).toBeNull();
    fireEvent.click(screen.getByRole("tab", { name: /Ingresos/ }));
    expect(screen.queryByText("Supermercado")).toBeNull();
    expect(screen.getByText("Sueldo")).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: /Ocultas/ }));
    expect(screen.getByRole("button", { name: "Mostrar Transporte" })).toBeTruthy();
  });

  it("shows only the person's own with the Mías tab", async () => {
    vi.mocked(referenceApi.categories).mockResolvedValue([catalogueRow, own]);
    renderRoute();
    await screen.findByText("Supermercado");
    fireEvent.click(screen.getByRole("tab", { name: /Mías/ }));
    expect(screen.queryByText("Supermercado")).toBeNull();
    expect(screen.getByText("Mascota")).toBeTruthy();
  });

  it("filters by the column headers and clears them", async () => {
    vi.mocked(referenceApi.categories).mockResolvedValue([catalogueRow, own]);
    renderRoute();
    await screen.findByText("Supermercado");
    fireEvent.click(screen.getByRole("button", { name: "Filtrar por Origen" }));
    fireEvent.click(await screen.findByRole("button", { name: "Tuya" }));
    expect(screen.queryByText("Supermercado")).toBeNull();
    expect(screen.getByText("Mascota")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Limpiar filtros/ }));
    expect(await screen.findByText("Supermercado")).toBeTruthy();
  });

  it("says nothing matches a search", async () => {
    vi.mocked(referenceApi.categories).mockResolvedValue([catalogueRow]);
    renderRoute();
    await screen.findByText("Supermercado");
    fireEvent.change(screen.getByLabelText("Buscar"), { target: { value: "gimnaci" } });
    expect(await screen.findByText(/Ninguna categoría coincide con «gimnaci»/)).toBeTruthy();
  });

  it("hides several at once from the selection bar", async () => {
    vi.mocked(referenceApi.categories).mockResolvedValue([
      catalogueRow,
      {
        ...catalogueRow,
        id: "019a0000-0000-7000-8000-0000000000a2",
        code: "SALARY",
        kind: "INCOME",
      },
    ]);
    vi.mocked(categoriesApi.preference).mockResolvedValue({ ...catalogueRow, hidden: true });
    renderRoute();
    fireEvent.click(await screen.findByRole("checkbox", { name: "Seleccionar Supermercado" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Seleccionar Sueldo" }));
    expect(screen.getByText("2 seleccionadas")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Ocultar" }));
    await waitFor(() => expect(categoriesApi.preference).toHaveBeenCalledTimes(2));
    expect(categoriesApi.preference).toHaveBeenCalledWith(catalogueRow.id, { hidden: true });
  });

  it("creates one with its name, icon and type", async () => {
    vi.mocked(referenceApi.categories).mockResolvedValue([catalogueRow]);
    vi.mocked(categoriesApi.create).mockResolvedValue(own);
    renderRoute();
    fireEvent.click(await screen.findByRole("button", { name: "Nueva categoría" }));
    fireEvent.change(await screen.findByLabelText("Nombre"), { target: { value: "Mascota" } });
    fireEvent.click(screen.getByRole("button", { name: "Huella de mascota" }));
    fireEvent.click(screen.getByRole("button", { name: /Crear|Guardar/ }));
    await waitFor(() =>
      expect(categoriesApi.create).toHaveBeenCalledWith({
        name: "Mascota",
        icon: "paw-print",
        kind: "EXPENSE",
      }),
    );
  });

  it("asks where its records go before deleting, offering only compatible categories", async () => {
    vi.mocked(referenceApi.categories).mockResolvedValue([catalogueRow, own]);
    vi.mocked(categoriesApi.impact).mockResolvedValue({
      transactions: 2,
      installmentPlans: 0,
      recurring: 1,
      templates: 0,
      hasExpense: true,
      hasIncome: false,
    });
    vi.mocked(categoriesApi.remove).mockResolvedValue(undefined);
    renderRoute();
    fireEvent.click(await screen.findByRole("button", { name: "Eliminar Mascota" }));
    expect(await screen.findByText("2 movimientos")).toBeTruthy();
    expect(screen.getByText("1 gasto fijo")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Eliminar" }));
    await waitFor(() =>
      expect(categoriesApi.remove).toHaveBeenCalledWith(own.id, { replaceWith: null }),
    );
  });
});
