import type { debts } from "@finance/contracts";

import type { IdempotentCommand } from "../../../../infra/cqrs/base-idempotent-command.handler";

export class CreateDebtCommand implements IdempotentCommand {
  readonly scope = "user" as const;

  constructor(
    public readonly userId: string,
    public readonly input: debts.CreateDebt,
    public readonly idempotencyKey: string,
  ) {}
}
