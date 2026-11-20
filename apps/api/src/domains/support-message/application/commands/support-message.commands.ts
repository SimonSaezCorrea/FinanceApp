import type { support } from "@finance/contracts";

import type { SystemCommand, UserScopedCommand } from "../../../../infra/cqrs/base-command.handler";
import type { IdempotentCommand } from "../../../../infra/cqrs/base-idempotent-command.handler";

/** `POST /support/messages` (specs/042). `sessionId` is the caller's session: its device label
 * is the "browser" technical datum. */
export class CreateSupportMessageCommand implements IdempotentCommand {
  readonly scope = "user" as const;
  constructor(
    public readonly userId: string,
    public readonly sessionId: string,
    public readonly idempotencyKey: string,
    public readonly input: support.CreateSupportMessageRequest,
  ) {}
}

/** `DELETE /support/messages/:id`: a HELP message is deleted, a PRODUCT one unlinked (FR-020). */
export class RemoveSupportMessageCommand implements UserScopedCommand {
  readonly scope = "user" as const;
  constructor(
    public readonly userId: string,
    public readonly id: string,
  ) {}
}

/**
 * Daily sweep (FR-016): deletes HELP messages answered more than six months ago. System-wide —
 * the same named exception to Principle II as the other maintenance purges.
 */
export class PurgeAnsweredHelpMessagesCommand implements SystemCommand {
  readonly scope = "system" as const;
}

/** Daily sweep (FR-008): retries the team notices that failed. System-wide, like the purges. */
export class NotifyPendingSupportMessagesCommand implements SystemCommand {
  readonly scope = "system" as const;
}
