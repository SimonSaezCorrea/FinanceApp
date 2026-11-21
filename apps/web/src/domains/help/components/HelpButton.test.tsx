import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { I18nextProvider } from "react-i18next";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { authApi } from "@finance/client";

import i18n from "../../../i18n";
import { HelpPanelProvider } from "../hooks/useHelpPanel";
import { HelpButton } from "./HelpButton";

const auth = vi.hoisted(() => ({ user: { helpSeen: [] as string[] } }));

vi.mock("../../auth/hooks/authContext", async () => {
  const { createContext } = await import("react");
  return {
    AuthContext: createContext({
      get user() {
        return auth.user;
      },
    }),
  };
});
vi.mock("@finance/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@finance/client")>()),
  authApi: { markHelpSeen: vi.fn() },
}));
vi.mock("@finance/help/lazy", async () => {
  const original = await import("@finance/help/render");
  return {
    loadHelpPage: vi.fn(async (section: string, lang: string) =>
      original.parseHelpPage(
        `pages/${section}/${lang}.md`,
        `---\ntitle: Cuotas\ndescription: Cómo funcionan.\n---\n\n## Para qué sirve {#purpose}\n\nTexto de cuotas.\n\n## Qué ves {#overview}\n\nx\n\n## Cómo se hace {#how}\n\nx\n\n## Conviene saber {#good-to-know}\n\nx\n\n## Relacionado {#related}\n\nx\n`,
      ),
    ),
  };
});

const mark = vi.mocked(authApi.markHelpSeen);

function renderButton() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <I18nextProvider i18n={i18n}>
        <MemoryRouter>
          <HelpPanelProvider>
            <HelpButton screen="installments" />
          </HelpPanelProvider>
        </MemoryRouter>
      </I18nextProvider>
    </QueryClientProvider>,
  );
}

describe("HelpButton (spec 043)", () => {
  beforeEach(async () => {
    mark.mockReset();
    auth.user = { helpSeen: [] };
    await i18n.changeLanguage("es");
  });

  it("is named after its section and shows the dot while the guide is unseen", () => {
    renderButton();
    const button = screen.getByRole("button", { name: "Cómo funciona Cuotas" });
    expect(button.querySelector("[data-help-unseen]")).not.toBeNull();
  });

  it("shows no dot once the account has seen the section", () => {
    auth.user = { helpSeen: ["installments"] };
    renderButton();
    const button = screen.getByRole("button", { name: "Cómo funciona Cuotas" });
    expect(button.querySelector("[data-help-unseen]")).toBeNull();
  });

  it("opens the panel with the page and marks the section as seen", async () => {
    mark.mockResolvedValue(undefined);
    renderButton();
    fireEvent.click(screen.getByRole("button", { name: "Cómo funciona Cuotas" }));
    expect(await screen.findByText("Texto de cuotas.")).toBeTruthy();
    expect(mark).toHaveBeenCalledWith("installments");
    // The open panel hides the page behind it from assistive tech; the button is still there.
    expect(
      screen
        .getByRole("button", { name: "Cómo funciona Cuotas", hidden: true })
        .querySelector("[data-help-unseen]"),
    ).toBeNull();
  });

  it("still opens the guide when saving the mark fails, and the dot comes back", async () => {
    mark.mockRejectedValue(new Error("offline"));
    renderButton();
    fireEvent.click(screen.getByRole("button", { name: "Cómo funciona Cuotas" }));
    expect(await screen.findByText("Texto de cuotas.")).toBeTruthy();
    await waitFor(() =>
      expect(
        screen
          .getByRole("button", { name: "Cómo funciona Cuotas", hidden: true })
          .querySelector("[data-help-unseen]"),
      ).not.toBeNull(),
    );
  });
});
