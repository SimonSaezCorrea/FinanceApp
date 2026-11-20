import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { I18nextProvider } from "react-i18next";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ApiRequestError } from "@finance/client";

import i18n from "../../../i18n";
import { supportApi } from "../api/supportApi";
import { SupportForm } from "./SupportForm";

vi.mock("../api/supportApi", () => ({
  supportApi: { create: vi.fn(), list: vi.fn(), remove: vi.fn() },
}));

const create = vi.mocked(supportApi.create);

function renderForm(props: Partial<Parameters<typeof SupportForm>[0]> = {}) {
  const onSent = vi.fn();
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <I18nextProvider i18n={i18n}>
        <SupportForm
          section="/accounts/:id"
          appVersion="v1.5"
          browser="Chrome · Windows"
          onSent={onSent}
          {...props}
        />
      </I18nextProvider>
    </QueryClientProvider>,
  );
  return { onSent };
}

const fill = () => {
  fireEvent.change(screen.getByLabelText("Asunto"), { target: { value: "No carga" } });
  fireEvent.change(screen.getByLabelText("Mensaje"), { target: { value: "Cuentas no carga" } });
};

describe("SupportForm (specs/042)", () => {
  beforeEach(() => {
    create.mockReset();
  });

  it("shows the technical data that will be sent and the screenshot as coming soon", () => {
    renderForm();
    // Where it happened: the tree starts at the screen they came from.
    expect(screen.getByText("Detalle de una cuenta")).toBeTruthy();
    expect(screen.getByText("v1.5")).toBeTruthy();
    expect(screen.getByText("Chrome · Windows")).toBeTruthy();
    expect(screen.getByText("Próximamente")).toBeTruthy();
  });

  it("sends with the technical data, and without it when unticked", async () => {
    create.mockResolvedValue({ id: "m1" } as never);
    const { onSent } = renderForm();
    fill();
    fireEvent.click(screen.getByRole("button", { name: "Enviar" }));
    await waitFor(() => expect(onSent).toHaveBeenCalled());
    expect(create.mock.calls[0]![0]).toEqual({
      type: "SUPPORT",
      subject: "No carga",
      body: "Cuentas no carga",
      technical: { section: "/accounts/detail", appVersion: "v1.5" },
    });

    fill();
    fireEvent.click(screen.getByRole("checkbox", { name: "Incluir datos técnicos" }));
    fireEvent.click(screen.getByRole("button", { name: "Enviar" }));
    await waitFor(() => expect(create).toHaveBeenCalledTimes(2));
    expect(create.mock.calls[1]![0].technical).toBeNull();
  });

  it("opened from an error: bug report chosen, the error in the technical data", async () => {
    create.mockResolvedValue({ id: "m1" } as never);
    renderForm({
      prefill: { type: "BUG_REPORT", error: { kind: "SERVER", code: "INTERNAL_ERROR" } },
    });
    expect(screen.getByText("INTERNAL_ERROR")).toBeTruthy();
    fill();
    fireEvent.click(screen.getByRole("button", { name: "Enviar" }));
    await waitFor(() => expect(create).toHaveBeenCalled());
    expect(create.mock.calls[0]![0]).toMatchObject({
      type: "BUG_REPORT",
      technical: { error: { kind: "SERVER", code: "INTERNAL_ERROR" } },
    });
  });

  it("warns that a PRODUCT message is kept without the person's name; not for HELP", () => {
    renderForm({ prefill: { type: "ADVICE" } });
    expect(screen.getByText(/sin tu nombre ni tu correo/)).toBeTruthy();
    renderForm({ prefill: { type: "SUPPORT" } });
    expect(screen.getAllByText(/sin tu nombre ni tu correo/)).toHaveLength(1);
  });

  it("at the daily limit says from when, and keeps what was written", async () => {
    create.mockRejectedValue(
      new ApiRequestError("SUPPORT_MESSAGE_LIMIT_REACHED", 429, undefined, {
        retryAt: "2026-11-20T15:00:00.000Z",
      }),
    );
    renderForm();
    fill();
    fireEvent.click(screen.getByRole("button", { name: "Enviar" }));
    expect(await screen.findByText(/Podrás volver a escribir desde/)).toBeTruthy();
    expect((screen.getByLabelText("Mensaje") as HTMLTextAreaElement).value).toBe(
      "Cuentas no carga",
    );
  });

  it("keeps what was written when the session expired", async () => {
    create.mockRejectedValue(new ApiRequestError("UNAUTHORIZED", 401));
    renderForm();
    fill();
    fireEvent.click(screen.getByRole("button", { name: "Enviar" }));
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect((screen.getByLabelText("Asunto") as HTMLInputElement).value).toBe("No carga");
  });

  it("picks where it happened from the app's tree, down to a part of a screen", async () => {
    create.mockResolvedValue({ id: "m1" } as never);
    renderForm();
    fireEvent.click(screen.getByRole("button", { name: "¿Dónde ocurrió?" }));
    const tree = await screen.findByRole("tree");
    // Nothing to accept until something else is marked.
    expect(screen.queryByRole("button", { name: "Aceptar" })).toBeNull();
    // Pressing a row with parts marks it AND opens it.
    fireEvent.click(within(tree).getByRole("button", { name: "Facturación" }));
    fireEvent.click(within(tree).getByRole("button", { name: "Pagar o prepagar" }));
    // Marking another screen closes the account's branch: only one way down stays open.
    fireEvent.click(within(tree).getByRole("button", { name: "Movimientos" }));
    expect(within(tree).queryByRole("button", { name: "Facturación" })).toBeNull();
    expect(within(tree).getByRole("button", { name: "Traspasos" })).toBeTruthy();
    // Pressing it again closes its parts.
    fireEvent.click(within(tree).getByRole("button", { name: "Movimientos" }));
    expect(within(tree).queryByRole("button", { name: "Traspasos" })).toBeNull();
    // Back to the part they meant.
    fireEvent.click(within(tree).getByRole("button", { name: "Cuentas" }));
    fireEvent.click(within(tree).getByRole("button", { name: "Detalle de una cuenta" }));
    fireEvent.click(within(tree).getByRole("button", { name: "Facturación" }));
    fireEvent.click(within(tree).getByRole("button", { name: "Pagar o prepagar" }));
    // Still open: the choice waits for "Aceptar".
    expect(screen.getByRole("tree")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Aceptar" }));
    await waitFor(() => expect(screen.queryByRole("tree")).toBeNull());
    expect(screen.getByText("Pagar o prepagar")).toBeTruthy();
    fill();
    fireEvent.click(screen.getByRole("button", { name: "Enviar" }));
    await waitFor(() => expect(create).toHaveBeenCalled());
    expect(create.mock.calls[0]![0].technical?.section).toBe("/accounts/detail/billing/pay");
  });
});
