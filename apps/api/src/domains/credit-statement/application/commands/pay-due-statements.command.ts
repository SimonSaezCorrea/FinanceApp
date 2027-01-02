import type { SystemCommand } from "../../../../infra/cqrs/base-command.handler";

/**
 * Records the payment of every statement whose due day arrived on a card that pays itself (spec
 * 045). System-wide — a named exception to Principle II like the other scheduled jobs — but each
 * payment goes through the user-scoped `PayCreditStatementCommand`, the same one as by hand.
 */
export class PayDueStatementsCommand implements SystemCommand {
  readonly scope = "system" as const;

  constructor(public readonly now: Date = new Date()) {}
}
