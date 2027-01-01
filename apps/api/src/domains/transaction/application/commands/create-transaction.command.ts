import type { transactions } from "@finance/contracts";

import type { IdempotentCommand } from "../../../../infra/cqrs/base-idempotent-command.handler";

export class CreateTransactionCommand implements IdempotentCommand {
  readonly scope = "user" as const;

  constructor(
    public readonly userId: string,
    public readonly input: transactions.CreateTransaction,
    public readonly idempotencyKey: string,
    /** Set only by the daily run of the fixed expenses, never from a request: the due date (UTC
     * midnight) of `input.recurringExpenseId` this movement records. */
    public readonly recurringDay?: Date,
  ) {}
}
