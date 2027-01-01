import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import type { transactions } from "@finance/contracts";

import "../../../i18n";
import { TransactionDetailModal } from "./TransactionDetailModal";

vi.mock("./AttachmentsSection", () => ({ AttachmentsSection: () => null }));
vi.mock("./TransactionDetailPanel", () => ({
  TransactionDetailPanel: ({ balanceAfter }: { balanceAfter: string | null }) => (
    <p>{`balance: ${balanceAfter}`}</p>
  ),
}));

const tx = (balanceAfter?: string | null) =>
  ({
    id: "t1",
    type: "EXPENSE",
    bankAccountId: "a1",
    balanceAfter,
  }) as unknown as transactions.Transaction;

const show = (opened: transactions.Transaction, items: transactions.Transaction[]) =>
  render(
    <TransactionDetailModal
      transaction={opened}
      items={items}
      accounts={[]}
      open
      onOpenChange={() => {}}
    />,
  );

describe("TransactionDetailModal balance after the movement", () => {
  it("shows the list's current figure, not the one it was opened with", () => {
    show(tx("900"), [tx("700")]);
    expect(screen.getByText("balance: 700")).toBeDefined();
  });

  it("uses the movement's own when it isn't in the list", () => {
    show(tx("900"), []);
    expect(screen.getByText("balance: 900")).toBeDefined();
  });

  it("has none when the API sends none", () => {
    show(tx(undefined), []);
    expect(screen.getByText("balance: null")).toBeDefined();
  });
});
