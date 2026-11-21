import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { I18nextProvider } from "react-i18next";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { loadHelpPage } from "@finance/help/lazy";

import i18n from "../../../i18n";
import { useHelpPanel } from "../hooks/helpPanelContext";
import { HelpPanelProvider } from "../hooks/useHelpPanel";

vi.mock("@finance/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@finance/client")>()),
  authApi: { markHelpSeen: vi.fn().mockResolvedValue(undefined) },
}));

const PAGES: Record<string, string> = {
  "installments/es": "Texto de cuotas. Ver [Deudas](help:debts#how).",
  "installments/en": "Installments text.",
  "debts/es": "Texto de deudas.",
};

vi.mock("@finance/help/lazy", async () => {
  const original = await import("@finance/help/render");
  return {
    loadHelpPage: vi.fn(async (section: string, lang: string) => {
      const text = PAGES[`${section}/${lang}`];
      if (!text) throw new Error("missing");
      return original.parseHelpPage(
        `pages/${section}/${lang}.md`,
        `---\ntitle: ${section}\ndescription: d\n---\n\n## Para qué sirve {#purpose}\n\n${text}\n\n## Qué ves {#overview}\n\nx\n\n## Cómo se hace {#how}\n\nx\n\n## Conviene saber {#good-to-know}\n\nx\n\n## Relacionado {#related}\n\nx\n`,
      );
    }),
  };
});

function Opener({
  screen: target,
}: Readonly<{ screen: "installments" | "accounts.detail.billing" }>) {
  const { openHelp } = useHelpPanel();
  const location = useLocation();
  return (
    <>
      <button type="button" onClick={() => openHelp(target)}>
        open
      </button>
      <p data-testid="path">{location.pathname + location.search + location.hash}</p>
      <p>Pantalla con datos</p>
    </>
  );
}

function renderPanel(target: "installments" | "accounts.detail.billing" = "installments") {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <I18nextProvider i18n={i18n}>
        <MemoryRouter initialEntries={["/installments?x=1"]}>
          <HelpPanelProvider>
            <Routes>
              <Route path="*" element={<Opener screen={target} />} />
            </Routes>
          </HelpPanelProvider>
        </MemoryRouter>
      </I18nextProvider>
    </QueryClientProvider>,
  );
}

describe("HelpPanel (spec 043)", () => {
  beforeEach(async () => {
    vi.mocked(loadHelpPage).mockClear();
    await i18n.changeLanguage("es");
  });

  it("loads the page in the app's language", async () => {
    await i18n.changeLanguage("en");
    renderPanel();
    fireEvent.click(screen.getByText("open"));
    expect(await screen.findByText("Installments text.")).toBeTruthy();
    expect(loadHelpPage).toHaveBeenCalledWith("installments", "en");
  });

  it("follows a help: link inside the panel and goes back", async () => {
    renderPanel();
    fireEvent.click(screen.getByText("open"));
    fireEvent.click(await screen.findByRole("link", { name: "Deudas" }));
    expect(await screen.findByText("Texto de deudas.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Volver" }));
    expect(await screen.findByText(/Texto de cuotas/)).toBeTruthy();
  });

  it("closing leaves the screen and its URL as they were", async () => {
    renderPanel();
    fireEvent.click(screen.getByText("open"));
    await screen.findByText(/Texto de cuotas/);
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.getByTestId("path").textContent).toBe("/installments?x=1");
    expect(screen.queryByText(/Texto de cuotas/)).toBeNull();
    expect(screen.getByText("Pantalla con datos")).toBeTruthy();
  });

  it("'Ir a la sección' navigates there and closes", async () => {
    renderPanel();
    fireEvent.click(screen.getByText("open"));
    await screen.findByText(/Texto de cuotas/);
    fireEvent.click(screen.getByRole("button", { name: "Ir a Cuotas" }));
    expect(screen.getByTestId("path").textContent).toBe("/installments");
    expect(screen.queryByText(/Texto de cuotas/)).toBeNull();
  });

  it("shows an error with a retry when the page can't load", async () => {
    renderPanel("accounts.detail.billing");
    fireEvent.click(screen.getByText("open"));
    expect(await screen.findByText("No pudimos cargar esta guía.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Reintentar" })).toBeTruthy();
  });
});
