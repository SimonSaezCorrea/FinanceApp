import { render } from "@testing-library/react";
import type { ReactNode } from "react";
import { I18nextProvider } from "react-i18next";
import { describe, expect, it, vi } from "vitest";

import type { accounts } from "@finance/contracts";

import i18n from "../../../i18n";
import { AccountListRow } from "./AccountListRow";

vi.mock("../../profile/components/MaskedAmount", () => ({
  MaskedAmount: ({ children }: { children: ReactNode }) => <>{children}</>,
}));
vi.mock("../../exchange-rates/components/ApproxAmount", () => ({
  ApproxAmount: ({ amount }: { amount: string }) => <span>{amount}</span>,
}));

const visa = (creditUsed: string) =>
  ({
    id: "a1",
    name: "Visa",
    type: "CREDIT_CARD",
    status: "ACTIVE",
    currency: "CLP",
    currentBalance: "0",
    creditUsed,
    cards: [],
  }) as unknown as accounts.BankAccount;

function shownFor(creditUsed: string) {
  const { container } = render(
    <I18nextProvider i18n={i18n}>
      <AccountListRow account={visa(creditUsed)} selected={false} onSelect={() => {}} />
    </I18nextProvider>,
  );
  return container.textContent ?? "";
}

describe("AccountListRow", () => {
  it("shows a card's debt as a negative", () => {
    expect(shownFor("100000.0000")).toContain("−$100.000");
  });

  it("shows money in favour as a plain amount", () => {
    const shown = shownFor("-100000.0000");
    expect(shown).toContain("$100.000");
    expect(shown).not.toContain("−");
    expect(shown).not.toContain("-");
  });
});
