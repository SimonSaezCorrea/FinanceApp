import type { UserScopedCommand } from "../../../../infra/cqrs/base-command.handler";

/** Turns a card's automatic payment on, or changes its source, or off (`null`). */
export class SetAutoPayCommand implements UserScopedCommand {
  readonly scope = "user" as const;

  constructor(
    public readonly userId: string,
    public readonly accountId: string,
    public readonly fromAccountId: string | null,
  ) {}
}
