import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { I18nextProvider } from "react-i18next";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { authApi } from "@finance/client";

import i18n from "../../../i18n";
import { HelpPanelProvider } from "../hooks/useHelpPanel";
import { HelpRoute } from "./HelpRoute";

const size = vi.hoisted(() => ({ width: 1000 }));

vi.mock("../../../shared/lib/useElementWidth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../../shared/lib/useElementWidth")>()),
  useElementWidth: () => [() => undefined, size.width],
}));
vi.mock("@finance/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@finance/client")>()),
  authApi: { markHelpSeen: vi.fn().mockResolvedValue(undefined) },
}));
vi.mock("@finance/help/lazy", async () => {
  const original = await import("@finance/help/render");
  return {
    loadHelpPage: vi.fn(async (section: string, lang: string) =>
      original.parseHelpPage(
        `pages/${section}/${lang}.md`,
        `---\ntitle: Página ${section}\ndescription: d\n---\n\n## Para qué sirve {#purpose}\n\nx\n\n## Qué ves {#overview}\n\nx\n\n## Cómo se hace {#how}\n\nx\n\n## Conviene saber {#good-to-know}\n\nx\n\n## Relacionado {#related}\n\nx\n`,
      ),
    ),
  };
});

function Where() {
  const { pathname } = useLocation();
  return <p data-testid="path">{pathname}</p>;
}

function renderAt(path: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <I18nextProvider i18n={i18n}>
        <MemoryRouter initialEntries={[path]}>
          <HelpPanelProvider>
            <Routes>
              <Route path="/help" element={<HelpRoute />} />
              <Route path="/help/:section" element={<HelpRoute />} />
            </Routes>
            <Where />
          </HelpPanelProvider>
        </MemoryRouter>
      </I18nextProvider>
    </QueryClientProvider>,
  );
}

describe("HelpRoute (spec 043)", () => {
  beforeEach(async () => {
    size.width = 1000;
    vi.mocked(authApi.markHelpSeen).mockClear();
    await i18n.changeLanguage("es");
  });

  it("lists the 13 sections grouped", () => {
    renderAt("/help");
    expect(screen.getAllByRole("button", { pressed: false }).length).toBeGreaterThan(10);
    expect(screen.getByText("Compromisos")).toBeTruthy();
    expect(screen.getByRole("button", { name: /Cuotas/ })).toBeTruthy();
  });

  it("previews the chosen section and opens it from there", async () => {
    renderAt("/help");
    fireEvent.click(screen.getByRole("button", { name: /Cuotas/ }));
    const open = await screen.findByRole("link", { name: /Abrir guía/ });
    expect(open.getAttribute("href")).toBe("/help/installments");
  });

  it("filters the index by name, ignoring accents", () => {
    renderAt("/help");
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "movimien" } });
    expect(screen.getByRole("button", { name: /Movimientos/ })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Cuotas/ })).toBeNull();
  });

  it("shows a page with its neighbours and marks it as seen", async () => {
    renderAt("/help/installments");
    expect(await screen.findByRole("heading", { name: "Página installments" })).toBeTruthy();
    expect(screen.getByRole("link", { name: /Anterior\s*Importar/ })).toBeTruthy();
    expect(screen.getByRole("link", { name: /Siguiente\s*Deudas/ })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Ir a Cuotas" }).getAttribute("href")).toBe(
      "/installments",
    );
    expect(authApi.markHelpSeen).toHaveBeenCalledWith("installments");
  });

  it("has no previous on the first page and no next on the last", async () => {
    const first = renderAt("/help/dashboard");
    await screen.findByRole("heading", { name: "Página dashboard" });
    expect(screen.queryByRole("link", { name: /Anterior/ })).toBeNull();
    first.unmount();
    renderAt("/help/support");
    await screen.findByRole("heading", { name: "Página support" });
    expect(screen.queryByRole("link", { name: /Siguiente/ })).toBeNull();
  });

  it("sends an unknown section back to the index", () => {
    renderAt("/help/nope");
    expect(screen.getByTestId("path").textContent).toBe("/help");
  });

  it("is one column when narrow: the index alone, then a page with a way back", async () => {
    size.width = 500;
    const index = renderAt("/help");
    // Each guide opens in place, with the way into it.
    fireEvent.click(screen.getByRole("button", { name: /Deudas/ }));
    expect((await screen.findByRole("link", { name: /Abrir guía/ })).getAttribute("href")).toBe(
      "/help/debts",
    );
    index.unmount();
    renderAt("/help/debts");
    await screen.findByRole("heading", { name: "Página debts" });
    expect(screen.getByRole("link", { name: "Cómo usar mifik" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^Cuotas/ })).toBeNull();
  });
});
