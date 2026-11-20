import { render, screen } from "@testing-library/react";
import { I18nextProvider } from "react-i18next";
import { RouterProvider, createMemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";

import i18n from "../i18n";
import { AuthContext, type AuthContextValue } from "../domains/auth/hooks/authContext";
import { RouteErrorBoundary } from "./RouteErrorBoundary";

vi.mock("../shared/lib/errorReporting", () => ({ reportError: vi.fn() }));

function Boom(): never {
  throw new Error("boom");
}

function renderCrash(user: AuthContextValue["user"]) {
  const router = createMemoryRouter(
    [{ path: "/accounts/:id", element: <Boom />, errorElement: <RouteErrorBoundary /> }],
    { initialEntries: ["/accounts/019a0000-0000-7000-8000-0000000000aa"] },
  );
  const value = { user, loading: false } as AuthContextValue;
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  render(
    <I18nextProvider i18n={i18n}>
      <AuthContext.Provider value={value}>
        <RouterProvider router={router} />
      </AuthContext.Provider>
    </I18nextProvider>,
  );
}

describe("RouteErrorBoundary — report this error (specs/042)", () => {
  it("offers to report the crash when there is a session", () => {
    renderCrash({ id: "u1" } as AuthContextValue["user"]);
    const link = screen.getByRole("link", { name: "Reportar este error" });
    const params = new URL(link.getAttribute("href")!, "https://x").searchParams;
    expect(params.get("origen")).toBe("CRASH");
    expect(params.get("tipo")).toBe("BUG_REPORT");
  });

  it("doesn't without a session", () => {
    renderCrash(null);
    expect(screen.queryByRole("link", { name: "Reportar este error" })).toBeNull();
  });
});
