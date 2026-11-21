import type { auth } from "@finance/contracts";

import type { UserScopedCommand } from "../../../../infra/cqrs/base-command.handler";

/** `POST /auth/me/help/seen` (spec 043): the person opened the guide of a section. */
export class MarkHelpSeenCommand implements UserScopedCommand {
  readonly scope = "user" as const;

  constructor(
    public readonly userId: string,
    public readonly section: auth.MarkHelpSeenRequest["section"],
  ) {}
}
