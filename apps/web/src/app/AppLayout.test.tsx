import { fireEvent, render, screen, within } from "@testing-library/react";
import { I18nextProvider } from "react-i18next";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { latestVersion } from "@finance/release-notes/src/lazy";

import i18n from "../i18n";
import { AppLayout } from "./AppLayout";

const auth = vi.hoisted(() => ({ user: {} as Record<string, unknown> }));
const logout = vi.hoisted(() => vi.fn(() => Promise.resolve()));
const viewport = vi.hoisted(() => ({ large: true }));

vi.mock("../domains/auth/hooks/useAuth", () => ({
  useAuth: () => ({ user: auth.user, logout }),
}));
vi.mock("../domains/profile/components/ThemeSync", () => ({ ThemeSync: () => null }));
vi.mock("../domains/transactions/components/TransactionCreateModal", () => ({
  TransactionCreateModal: () => null,
}));
const attention = vi.hoisted(() => ({
  items: [] as Record<string, unknown>[],
  countBySection: {} as Record<string, number>,
}));
vi.mock("./nav/useNavAttention", () => ({ useNavAttention: () => attention }));
vi.mock("@finance/ui/src/shared/lib/useMediaQuery", () => ({
  useMediaQuery: () => viewport.large,
}));

function renderLayout(path = "/") {
  return render(
    <I18nextProvider i18n={i18n}>
      <MemoryRouter initialEntries={[path]}>
        <AppLayout>
          <p>content</p>
        </AppLayout>
      </MemoryRouter>
    </I18nextProvider>,
  );
}

const user = (seen: string | null) => ({
  name: "Ana",
  email: "ana@test.local",
  emailVerified: true,
  releaseNotesSeenVersion: seen,
});

describe("AppLayout · Novedades (spec 038)", () => {
  beforeEach(() => {
    viewport.large = true;
    globalThis.localStorage?.clear();
  });

  it("links to Novedades and says there is something new until the newest was seen", () => {
    auth.user = user(null);
    renderLayout();
    const link = screen.getByRole("link", { name: /Novedades/ });
    expect(link.getAttribute("href")).toBe("/whats-new");
    expect(link.textContent).toContain("hay novedades");
  });

  it("drops the dot once the newest version was seen (on any device: it comes from the account)", () => {
    auth.user = user(latestVersion());
    renderLayout();
    const link = screen.getByRole("link", { name: /Novedades/ });
    expect(link.textContent).not.toContain("hay novedades");
  });

  it("an API that predates it (no field) still shows the dot", () => {
    auth.user = { name: "Ana", email: "ana@test.local", emailVerified: true };
    renderLayout();
    expect(screen.getByRole("link", { name: /Novedades/ }).textContent).toContain("hay novedades");
  });
});

describe("AppLayout · logo and leaving", () => {
  beforeEach(() => {
    logout.mockClear();
    viewport.large = true;
    globalThis.localStorage?.clear();
    auth.user = user(null);
  });

  it("the open sidebar's logo goes to the Panel", () => {
    renderLayout();
    expect(screen.getByRole("link", { name: "Ir al Panel" }).getAttribute("href")).toBe("/");
  });

  it("the contracted rail's logo goes to the Panel too", () => {
    globalThis.localStorage?.setItem("finance.sidebarCollapsed", "1");
    renderLayout();
    expect(screen.getByRole("link", { name: "Ir al Panel" }).getAttribute("href")).toBe("/");
  });

  it("Salir asks: the public site in a new tab (still signed in) or sign out", async () => {
    renderLayout();
    expect(screen.queryByRole("link", { name: /Ir al sitio/ })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Salir" }));
    const dialog = await screen.findByRole("dialog", { name: "¿Qué quieres hacer?" });
    const site = within(dialog).getByRole("link", { name: /Ir al sitio de/ });
    expect(site.getAttribute("href")).toBe("http://localhost:4321/");
    expect(site.getAttribute("target")).toBe("_blank");
    expect(logout).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole("button", { name: /Cerrar sesión/ }));
    expect(logout).toHaveBeenCalledTimes(1);
  });

  it("the phone header's logo goes to the Panel", () => {
    viewport.large = false;
    renderLayout();
    expect(screen.getByRole("link", { name: "Ir al Panel" }).getAttribute("href")).toBe("/");
  });
});

describe("AppLayout · pinned sections, groups and Nuevo", () => {
  beforeEach(() => {
    viewport.large = true;
    globalThis.localStorage?.clear();
    auth.user = user(null);
    attention.items = [];
    attention.countBySection = {};
  });

  it("starts with the daily three pinned, and a pinned section is not repeated in its group", () => {
    renderLayout();
    expect(screen.getAllByRole("link", { name: /^Cuentas/ })).toHaveLength(1);
    expect(screen.getByRole("button", { name: "Quitar Cuentas de fijados" })).toBeTruthy();
    // "Tu dinero" only held Cuentas and Movimientos, both pinned: the group disappears.
    expect(screen.queryByRole("button", { name: /Tu dinero/ })).toBeNull();
  });

  it("unpinning puts the section back in its group, and the choice is remembered", () => {
    renderLayout("/accounts");
    fireEvent.click(screen.getByRole("button", { name: "Quitar Cuentas de fijados" }));
    expect(screen.getByRole("button", { name: /Tu dinero/ }).getAttribute("aria-expanded")).toBe(
      "true",
    );
    expect(screen.getByRole("button", { name: "Fijar Cuentas arriba" })).toBeTruthy();
    expect(JSON.parse(globalThis.localStorage.getItem("finance.nav.pinned") ?? "[]")).not.toContain(
      "/accounts",
    );
  });

  it("a closed group with something due says so, and opens on click", () => {
    attention.countBySection = { "/debts": 2 };
    renderLayout();
    const group = screen.getByRole("button", { name: /Compromisos/ });
    expect(group.getAttribute("aria-expanded")).toBe("false");
    expect(group.textContent).toContain("2 requieren atención");
    fireEvent.click(group);
    expect(screen.getByRole("link", { name: /Deudas/ }).textContent).toContain("2");
  });

  it("Nuevo opens the actions, and a letter runs one", () => {
    renderLayout();
    fireEvent.click(screen.getByRole("button", { name: /^Nuevo/ }));
    const menu = screen.getByRole("menu", { name: "Nuevo" });
    expect(within(menu).getAllByRole("menuitem")).toHaveLength(5);
    fireEvent.keyDown(menu, { key: "i" });
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("Ctrl K opens the palette; typing filters sections, actions and guides", async () => {
    renderLayout();
    fireEvent.keyDown(globalThis.window, { key: "k", ctrlKey: true });
    const box = await screen.findByRole("combobox");
    fireEvent.change(box, { target: { value: "dolar" } });
    const list = screen.getByRole("listbox");
    expect(within(list).getByText("Tipos de cambio")).toBeTruthy();
    expect(within(list).getByText("Guía: Tipos de cambio")).toBeTruthy();
    fireEvent.change(box, { target: { value: "zzzz" } });
    expect(screen.getByText(/Nada coincide/)).toBeTruthy();
  });
});
