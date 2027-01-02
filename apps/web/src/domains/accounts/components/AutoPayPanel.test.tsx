import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { I18nextProvider } from "react-i18next";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { accounts } from "@finance/contracts";

import i18n from "../../../i18n";
import { accountsApi } from "../api/accountsApi";
import { autoPayPreview, autoPaySources, statementDays } from "../lib/autoPay";
import { AutoPayPanel } from "./AutoPayPanel";

vi.mock("../api/accountsApi", () => ({
  accountsApi: { list: vi.fn(), setAutoPay: vi.fn(async () => []) },
}));

const account = (over: Partial<accounts.BankAccount>) =>
  ({
    id: "card",
    name: "Visa",
    type: "CREDIT_CARD",
    status: "ACTIVE",
    currency: "CLP",
    currentBalance: "0",
    autoPay: null,
    ...over,
  }) as accounts.BankAccount;
const checking = account({ id: "src", name: "Corriente", type: "CHECKING" });
const statement = (id: string, dueDate: string, over: Partial<accounts.CreditStatement> = {}) =>
  ({
    id,
    status: "PENDING",
    currency: "CLP",
    closedAt: "2026-07-22T12:00:00.000Z",
    dueDate,
    paidAt: null,
    transferredAt: null,
    remainingAmount: "300000",
    ...over,
  }) as accounts.CreditStatement;

function renderPanel(card: accounts.BankAccount, statements: accounts.CreditStatement[] = []) {
  const onClose = vi.fn();
  render(
    <QueryClientProvider client={new QueryClient()}>
      <I18nextProvider i18n={i18n}>
        <AutoPayPanel account={card} statements={statements} onClose={onClose} />
      </I18nextProvider>
    </QueryClientProvider>,
  );
  return { onClose };
}

describe("autoPay rules shown before turning it on (spec 045)", () => {
  it("offers only active accounts in the card's currency that aren't credit cards", () => {
    const all = [
      checking,
      account({ id: "off", type: "CHECKING", status: "INACTIVE" }),
      account({ id: "usd", type: "CHECKING", currency: "USD" }),
      account({ id: "other-card" }),
    ];
    expect(autoPaySources(account({}), all).map((a) => a.id)).toEqual(["src"]);
  });

  it("tells the next statement it pays from those already past due", () => {
    const now = new Date(2026, 7, 5, 12);
    const { next, overdue } = autoPayPreview(
      account({}),
      [
        statement("today", new Date(2026, 7, 5, 23, 59).toISOString()),
        statement("past", new Date(2026, 6, 5, 23, 59).toISOString()),
        statement("usd", new Date(2026, 7, 5).toISOString(), { currency: "USD" }),
        statement("nothing", new Date(2026, 7, 5).toISOString(), { remainingAmount: "0" }),
      ],
      now,
    );
    expect(next?.id).toBe("today");
    expect(overdue.map((s) => s.id)).toEqual(["past"]);
  });

  it("never promises one the person left out, whether it is on or still off", () => {
    const now = new Date(2026, 7, 5, 12);
    const first = new Date(2026, 7, 8).toISOString();
    const { next } = autoPayPreview(
      account({}),
      [
        statement("undone", first, { autoPayMode: "EXCLUDED" }),
        statement("later", new Date(2026, 8, 8).toISOString()),
      ],
      now,
    );
    expect(next?.id).toBe("later");
  });

  it("dates a missing movement only on days that fall inside the statement", () => {
    const at = (...args: [number, number, number, number, number]) => new Date(...args);
    const exact = { periodStart: at(2026, 6, 5, 0, 0), closedAt: at(2026, 7, 4, 23, 59) };
    const midday = { periodStart: at(2026, 6, 5, 9, 30), closedAt: at(2026, 7, 4, 0, 0) };
    const days = (s: typeof exact) =>
      statementDays({
        periodStart: s.periodStart.toISOString(),
        closedAt: s.closedAt.toISOString(),
      });
    expect(days(exact)).toEqual({ from: "2026-07-05", to: "2026-08-04" });
    expect(days(midday)).toEqual({ from: "2026-07-06", to: "2026-08-03" });
  });
});

describe("AutoPayPanel", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(accountsApi.list).mockResolvedValue([checking]);
  });

  it("warns about what is past due and turns it on from the chosen account", async () => {
    const { onClose } = renderPanel(account({}), [statement("past", "2020-01-05T12:00:00.000Z")]);
    expect(screen.getByText(/no se pagará sola/)).toBeDefined();
    fireEvent.click(await screen.findByText(i18n.t("accounts.detail.payFromAccountPlaceholder")));
    fireEvent.click(await screen.findByText(/^Corriente/));
    fireEvent.click(screen.getByRole("button", { name: i18n.t("accounts.autoPay.turnOn") }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(accountsApi.setAutoPay).toHaveBeenCalledWith("card", {
      enabled: true,
      fromAccountId: "src",
    });
  });

  it("turns it off", async () => {
    renderPanel(account({ autoPay: { fromAccountId: "src", since: "2026-07-01T00:00:00.000Z" } }));
    fireEvent.click(screen.getByRole("button", { name: i18n.t("accounts.autoPay.turnOff") }));
    await waitFor(() =>
      expect(accountsApi.setAutoPay).toHaveBeenCalledWith("card", { enabled: false }),
    );
  });
});
