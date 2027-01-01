import type { SystemCommand } from "../../../../infra/cqrs/base-command.handler";

/**
 * Daily run: records every due date that has arrived of the fixed expenses that record
 * themselves. System-wide — a named exception to Principle II like the other crons — but each
 * movement goes through a user-scoped `CreateTransactionCommand`, so every rule of recording one
 * by hand applies.
 */
export class RecordDueRecurringExpensesCommand implements SystemCommand {
  readonly scope = "system" as const;

  constructor(public readonly now: Date = new Date()) {}
}
