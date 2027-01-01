import { recurring } from "@finance/contracts";

import type { BankAccountRepositoryPort } from "../../bank-account/domain/ports/bank-account.repository.port";
import { CardRequiredError } from "../../transaction/domain/errors";
import {
  RecurringAutoAccountRequiredError,
  RecurringAutoCurrencyMismatchError,
} from "../domain/errors";

/** Refuses automatic recording on an account where every due date would fail (or, in another
 * currency, would take the wrong amount). */
export async function assertCanAutoRecord(
  accounts: Pick<BankAccountRepositoryPort, "findById">,
  userId: string,
  series: { bankAccountId?: string | null; cardId?: string | null; currency: string },
): Promise<void> {
  const account = series.bankAccountId
    ? await accounts.findById(userId, series.bankAccountId)
    : null;
  switch (recurring.autoRecordProblem(series, account?.snapshot())) {
    case "RECURRING_AUTO_ACCOUNT_REQUIRED":
      throw new RecurringAutoAccountRequiredError();
    case "CARD_REQUIRED":
      throw new CardRequiredError();
    case "RECURRING_AUTO_CURRENCY_MISMATCH":
      throw new RecurringAutoCurrencyMismatchError();
  }
}
