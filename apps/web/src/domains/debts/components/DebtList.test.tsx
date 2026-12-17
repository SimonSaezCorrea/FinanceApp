import { fireEvent, render, screen, within } from "@testing-library/react";
import { I18nextProvider } from "react-i18next";
import { describe, expect, it, vi } from "vitest";

import type { debts } from "@finance/contracts";

import i18n from "../../../i18n";
import { makeDebt } from "../testing/debtFixture";
import { DebtList } from "./DebtList";

function renderList(list: debts.Debt[], onSelect = vi.fn()) {
  render(
    <I18nextProvider i18n={i18n}>
      <DebtList
        debts={list}
        onSelect={onSelect}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
        emptyTitle="Sin deudas"
      />
    </I18nextProvider>,
  );
  return onSelect;
}

// A tap on a `SwipeRow` is a pointer gesture with no travel (see `DebtsRoute.test`).
function tap(el: HTMLElement) {
  const pointer = (target: HTMLElement | Document, type: string) =>
    fireEvent(target, new MouseEvent(type, { clientX: 200, bubbles: true }));
  pointer(el, "pointerdown");
  pointer(document, "pointerup");
}

const carpe = [
  makeDebt({ id: "c1", title: "Transferencia Carpe", principal: "15000.0000" }),
  makeDebt({ id: "c2", title: "Deuda CarpeDiem", principal: "10000.0000" }),
  makeDebt({ id: "c3", title: "Pago a celeste", principal: "7400.0000" }),
];

describe("DebtList grouping", () => {
  it("shows one line with the total for a person with several open debts", () => {
    renderList([...carpe, makeDebt({ id: "x", counterparty: "Ximena", principal: "5000.0000" })]);

    expect(screen.getAllByText("Carpe Diem")).toHaveLength(1);
    expect(screen.getByText(/32\.400/)).toBeDefined();
    expect(screen.getByText(/3 deudas/)).toBeDefined();
    // Collapsed: the individual concepts are not listed yet.
    expect(screen.queryByText("Transferencia Carpe")).toBeNull();
    expect(screen.getByText("Ximena")).toBeDefined();
  });

  it("opens the group to its debts and selects one of them", () => {
    const onSelect = renderList(carpe);

    const header = screen.getByRole("button", { name: /Ver las deudas de Carpe Diem/ });
    expect(header.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(header);

    expect(header.getAttribute("aria-expanded")).toBe("true");
    const panel = document.getElementById(header.getAttribute("aria-controls")!)!;
    expect(within(panel).getByText("Transferencia Carpe")).toBeDefined();
    expect(within(panel).getByText("Pago a celeste")).toBeDefined();

    tap(within(panel).getByText("Deuda CarpeDiem"));
    expect(onSelect).toHaveBeenCalledWith("c2");
  });

  it("collapses the group again", () => {
    renderList(carpe);
    fireEvent.click(screen.getByRole("button", { name: /Ver las deudas de Carpe Diem/ }));
    fireEvent.click(screen.getByRole("button", { name: /Ocultar las deudas de Carpe Diem/ }));
    expect(screen.queryByText("Transferencia Carpe")).toBeNull();
  });

  it("does not group a person with a single debt", () => {
    renderList([carpe[0]!]);
    expect(screen.queryByRole("button", { name: /Ver las deudas/ })).toBeNull();
    expect(screen.getByText("Carpe Diem")).toBeDefined();
  });
});
