import type { BankAccount } from "../../bank-account/domain/bank-account.aggregate";
import { AutoPaySourceInactiveError, AutoPaySourceNotAllowedError } from "../domain/errors";

/** Checked when it is chosen and again when it pays: the account may have changed since. */
export function assertAutoPaySource(card: BankAccount, source: BankAccount): void {
  if (source.type === "CREDIT_CARD" || source.snapshot().currency !== card.snapshot().currency) {
    throw new AutoPaySourceNotAllowedError();
  }
  if (source.snapshot().status !== "ACTIVE") throw new AutoPaySourceInactiveError();
}
