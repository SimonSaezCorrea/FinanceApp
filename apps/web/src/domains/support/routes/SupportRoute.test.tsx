import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { I18nextProvider } from "react-i18next";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { support } from "@finance/contracts";

import i18n from "../../../i18n";
import { supportApi } from "../api/supportApi";
import { SupportRoute } from "./SupportRoute";

vi.mock("../api/supportApi", () => ({
  supportApi: { create: vi.fn(), list: vi.fn(), remove: vi.fn() },
}));
vi.mock("../../auth/hooks/useAuth", () => ({
  useAuth: () => ({ user: { email: "ana@example.com", emailVerified: true } }),
}));
vi.mock("../../profile/api/sessionsApi", () => ({
  sessionsApi: {
    list: vi
      .fn()
      .mockResolvedValue([{ id: "s1", isCurrent: true, deviceLabel: "Firefox · Linux" }]),
  },
}));

const api = vi.mocked(supportApi);

const message = (overrides: Partial<support.SupportMessage> = {}): support.SupportMessage => ({
  id: "019a0000-0000-7000-8000-0000000000a1",
  type: "SUPPORT",
  class: "HELP",
  status: "RECEIVED",
  subject: "No entiendo la facturación",
  body: "¿Cómo se genera?",
  technical: null,
  createdAt: "2026-11-19T15:00:00.000Z",
  answeredAt: null,
  ...overrides,
});

function renderRoute(path = "/support") {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <I18nextProvider i18n={i18n}>
        <MemoryRouter initialEntries={[path]}>
          <SupportRoute />
        </MemoryRouter>
      </I18nextProvider>
    </QueryClientProvider>,
  );
}

describe("SupportRoute (specs/042)", () => {
  beforeEach(() => {
    api.list.mockReset();
    api.create.mockReset();
    api.remove.mockReset();
  });

  it("lists my messages with their status, and an empty state when there are none", async () => {
    api.list.mockResolvedValue({
      items: [
        message(),
        message({
          id: "019a0000-0000-7000-8000-0000000000a2",
          subject: "Idea",
          type: "ADVICE",
          class: "PRODUCT",
          status: "ANSWERED",
          answeredAt: "2026-11-19T16:00:00.000Z",
        }),
      ],
    });
    renderRoute();
    expect(await screen.findByText("No entiendo la facturación")).toBeTruthy();
    expect(screen.getByText("Recibido")).toBeTruthy();
    expect(screen.getByText("Respondido")).toBeTruthy();
  });

  it("shows the empty state when nothing was sent", async () => {
    api.list.mockResolvedValue({ items: [] });
    renderRoute();
    expect(await screen.findByText("Todavía no nos has escrito.")).toBeTruthy();
  });

  it("sends and confirms that the reply goes to the email", async () => {
    api.list.mockResolvedValue({ items: [] });
    api.create.mockResolvedValue(message());
    renderRoute();
    fireEvent.change(await screen.findByLabelText("Asunto"), { target: { value: "Hola" } });
    fireEvent.change(screen.getByLabelText("Mensaje"), { target: { value: "Una duda" } });
    fireEvent.click(screen.getByRole("button", { name: "Enviar" }));
    expect(await screen.findByText("Recibimos tu mensaje")).toBeTruthy();
    expect(screen.getByText("Te responderemos a ana@example.com.")).toBeTruthy();
  });

  it("opened from an error: bug report chosen with its code", async () => {
    api.list.mockResolvedValue({ items: [] });
    renderRoute(
      "/support?nuevo=1&tipo=BUG_REPORT&origen=NOT_FOUND&codigo=ACCOUNT_NOT_FOUND&seccion=/accounts/:id",
    );
    expect(await screen.findByText("ACCOUNT_NOT_FOUND")).toBeTruthy();
    expect((screen.getByLabelText("Tipo") as HTMLSelectElement).value).toBe("BUG_REPORT");
    expect(screen.getByText("Detalle de una cuenta")).toBeTruthy();
  });

  it("deletes a message after confirming, saying what happens by class", async () => {
    api.list.mockResolvedValue({ items: [message({ type: "ADVICE", class: "PRODUCT" })] });
    api.remove.mockResolvedValue(undefined);
    renderRoute();
    fireEvent.click(await screen.findByText("No entiendo la facturación"));
    fireEvent.click(await screen.findByRole("button", { name: "Eliminar" }));
    expect(await screen.findByText(/Lo conservamos para mejorar/)).toBeTruthy();
    const confirm = screen.getAllByRole("button", { name: "Eliminar" }).at(-1)!;
    fireEvent.click(confirm);
    await waitFor(() => expect(api.remove).toHaveBeenCalledWith(message().id));
  });
});
