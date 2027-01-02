import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { I18nextProvider } from "react-i18next";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ApiRequestError } from "@finance/client";
import type { transactions } from "@finance/contracts";

import i18n from "../../../i18n";
import { transactionsApi } from "../api/transactionsApi";
import { TransactionDeleteConfirm } from "./TransactionDeleteConfirm";

vi.mock("../api/transactionsApi", () => ({ transactionsApi: { remove: vi.fn() } }));
vi.mock("../../reference/hooks/useCategoryCatalog", () => ({
  useCategoryCatalog: () => ({ nameOf: () => null }),
}));

const tx = {
  id: "t1",
  type: "EXPENSE",
  amount: "20000",
  currency: "CLP",
  occurredAt: "2026-07-20T12:00:00.000Z",
  description: "Café",
  bankAccountId: "a1",
} as unknown as transactions.Transaction;

const asks = (blocked: string | null) =>
  new ApiRequestError("STATEMENT_ANSWER_REQUIRED", 409, undefined, {
    questions: [
      {
        statementId: "st1",
        accountId: "a1",
        periodStart: "2026-07-05T12:00:00.000Z",
        closedAt: "2026-08-04T12:00:00.000Z",
        currency: "CLP",
        kind: "CHANGE",
        settled: "FULL",
        foreign: false,
        currentTotal: "320000",
        newTotal: "300000",
        blocked,
      },
    ],
  });

function renderConfirm() {
  const onDeleted = vi.fn();
  const onOpenChange = vi.fn();
  render(
    <QueryClientProvider client={new QueryClient()}>
      <I18nextProvider i18n={i18n}>
        <TransactionDeleteConfirm
          transaction={tx}
          accounts={[]}
          onOpenChange={onOpenChange}
          onDeleted={onDeleted}
        />
      </I18nextProvider>
    </QueryClientProvider>,
  );
  fireEvent.click(screen.getByRole("button", { name: i18n.t("common.delete") }));
  return { onDeleted, onOpenChange };
}

// Spec 045: the movement is part of what a payment covered.
describe("TransactionDeleteConfirm — a movement of a paid statement", () => {
  beforeEach(() => vi.clearAllMocks());

  it("deletes it once the person says the bank's payment was different too", async () => {
    vi.mocked(transactionsApi.remove)
      .mockRejectedValueOnce(asks(null))
      .mockResolvedValueOnce(undefined);
    const { onDeleted } = renderConfirm();
    fireEvent.click(
      await screen.findByRole("button", { name: i18n.t("accounts.question.correct") }),
    );
    await waitFor(() => expect(onDeleted).toHaveBeenCalledWith(tx));
    expect(transactionsApi.remove).toHaveBeenLastCalledWith("t1", {
      statementAnswers: [{ statementId: "st1", include: true, expectedTotal: "300000" }],
    });
  });

  it("leaves the movement alone, without asking to delete it again, when kept as it is", async () => {
    vi.mocked(transactionsApi.remove).mockRejectedValueOnce(asks(null));
    const { onOpenChange } = renderConfirm();
    fireEvent.click(await screen.findByRole("button", { name: i18n.t("accounts.question.keep") }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(transactionsApi.remove).toHaveBeenCalledTimes(1);
  });

  it("offers no way to correct what can't be corrected, and says why", async () => {
    vi.mocked(transactionsApi.remove).mockRejectedValueOnce(asks("STATEMENT_CORRECTION_TOO_LOW"));
    renderConfirm();
    expect(await screen.findByText(i18n.t("errors.STATEMENT_CORRECTION_TOO_LOW"))).toBeDefined();
    expect(screen.queryByRole("button", { name: i18n.t("accounts.question.correct") })).toBeNull();
  });
});
