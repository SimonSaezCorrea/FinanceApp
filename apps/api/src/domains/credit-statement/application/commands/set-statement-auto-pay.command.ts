import type { UserScopedCommand } from "../../../../infra/cqrs/base-command.handler";

/** "No pagar sola esta vez" (`false`) / "Volver a pagar sola" (`true`). */
export class SetStatementAutoPayCommand implements UserScopedCommand {
  readonly scope = "user" as const;

  constructor(
    public readonly userId: string,
    public readonly accountId: string,
    public readonly statementId: string,
    public readonly automatic: boolean,
  ) {}
}
