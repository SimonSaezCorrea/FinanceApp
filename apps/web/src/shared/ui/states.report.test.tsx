import { render, screen } from "@testing-library/react";
import { I18nextProvider } from "react-i18next";
import { describe, expect, it } from "vitest";

import { ApiRequestError } from "@finance/client";

import i18n from "../../i18n";
import { ErrorState } from "./states";

const renderState = (error: unknown) =>
  render(
    <I18nextProvider i18n={i18n}>
      <ErrorState error={error} />
    </I18nextProvider>,
  );

describe("ErrorState — 'Reportar este error' (specs/042 FR-002)", () => {
  it("offers it on a server error, with the code and the section", () => {
    window.history.pushState({}, "", "/accounts/019a0000-0000-7000-8000-0000000000aa?tab=x");
    renderState(new ApiRequestError("INTERNAL_ERROR", 500));
    const link = screen.getByRole("link", { name: "Reportar este error" });
    const href = new URL(link.getAttribute("href")!, "https://app.mifik.cl");
    expect(href.pathname).toBe("/support");
    expect(href.searchParams.get("tipo")).toBe("BUG_REPORT");
    expect(href.searchParams.get("origen")).toBe("SERVER");
    expect(href.searchParams.get("codigo")).toBe("INTERNAL_ERROR");
    expect(href.searchParams.get("seccion")).toBe("/accounts/:id");
  });

  it("offers it on not found", () => {
    renderState(new ApiRequestError("ACCOUNT_NOT_FOUND", 404));
    const link = screen.getByRole("link", { name: "Reportar este error" });
    expect(new URL(link.getAttribute("href")!, "https://x").searchParams.get("origen")).toBe(
      "NOT_FOUND",
    );
  });

  it("not on a connection error nor on an expired session", () => {
    renderState(new TypeError("Failed to fetch"));
    expect(screen.queryByRole("link", { name: "Reportar este error" })).toBeNull();
    renderState(new ApiRequestError("UNAUTHORIZED", 401));
    expect(screen.queryByRole("link", { name: "Reportar este error" })).toBeNull();
  });
});
