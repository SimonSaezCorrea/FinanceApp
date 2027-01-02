import type { transactions } from "@finance/contracts";

import type { UserScopedCommand } from "../../../../infra/cqrs/base-command.handler";

export class RemoveTransactionCommand implements UserScopedCommand {
  readonly scope = "user" as const;

  constructor(
    public readonly userId: string,
    public readonly id: string,
    /** Spec 045: the answer to whether the bank's payment was different too. */
    public readonly statementAnswers: transactions.StatementAnswers = [],
  ) {}
}
