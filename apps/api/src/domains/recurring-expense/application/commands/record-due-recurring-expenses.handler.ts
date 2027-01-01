import { Inject, Injectable, Logger } from "@nestjs/common";
import { CommandBus, CommandHandler, EventBus } from "@nestjs/cqrs";

import { BaseCommandHandler, type HandleResult } from "../../../../infra/cqrs/base-command.handler";
import { generateRowId } from "../../../../infra/id/generate-row-id";
import { todayInChile } from "../../../../infra/time/chile-day";
import {
  BANK_ACCOUNT_REPOSITORY,
  type BankAccountRepositoryPort,
} from "../../../bank-account/domain/ports/bank-account.repository.port";
import { CreateTransactionCommand } from "../../../transaction/application/commands/create-transaction.command";
import {
  RECURRING_PAYMENT_LOOKUP,
  type RecurringPaymentLookupPort,
} from "../../../transaction/domain/ports/recurring-payment-lookup.port";
import { OccurrenceAlreadyRecordedError } from "../../domain/errors";
import type { RecurringExpense } from "../../domain/recurring-expense.aggregate";
import {
  RECURRING_EXPENSE_REPOSITORY,
  type RecurringExpenseRepositoryPort,
} from "../../domain/ports/recurring-expense.repository.port";
import { assertCanAutoRecord } from "../auto-record";
import { RecordDueRecurringExpensesCommand } from "./record-due-recurring-expenses.command";

/**
 * Records the due dates of every series, oldest first. A due date the person already paid and
 * linked by hand is only marked as done. A series that fails stops at that date, keeps the
 * reason (`autoRecordError`, shown in the app) and is tried again on the next run; the others go on.
 */
@Injectable()
@CommandHandler(RecordDueRecurringExpensesCommand)
export class RecordDueRecurringExpensesHandler extends BaseCommandHandler<
  RecordDueRecurringExpensesCommand,
  number,
  null
> {
  private readonly logger = new Logger(RecordDueRecurringExpensesHandler.name);

  constructor(
    eventBus: EventBus,
    private readonly commandBus: CommandBus,
    @Inject(RECURRING_EXPENSE_REPOSITORY) private readonly repo: RecurringExpenseRepositoryPort,
    @Inject(RECURRING_PAYMENT_LOOKUP) private readonly payments: RecurringPaymentLookupPort,
    @Inject(BANK_ACCOUNT_REPOSITORY)
    private readonly accounts: Pick<BankAccountRepositoryPort, "findById">,
  ) {
    super(eventBus);
  }

  protected async loadContext(): Promise<null> {
    return null;
  }

  protected async handle(
    command: RecordDueRecurringExpensesCommand,
  ): Promise<HandleResult<number>> {
    const today = todayInChile(command.now);
    let recorded = 0;
    for (const series of await this.repo.listRecording()) {
      try {
        for (const day of series.daysToRecord(today)) {
          if (await this.record(series, day)) recorded++;
        }
      } catch (error) {
        // Another run (two containers overlap during a deploy) got there first.
        if (error instanceof OccurrenceAlreadyRecordedError) continue;
        await this.reportFailure(series, error);
      }
    }
    return { result: recorded, events: [] };
  }

  private async record(series: RecurringExpense, day: Date): Promise<boolean> {
    const s = series.snapshot();
    const { from, to } = series.paymentWindow(day);
    if (await this.payments.existsForSeries(s.userId, s.id, from, to)) {
      await this.repo.claimOccurrence(s.userId, s.id, day);
      return false;
    }
    // Checked again here: the account's currency may have changed since the series was saved.
    await assertCanAutoRecord(this.accounts, s.userId, s);
    await this.commandBus.execute(
      new CreateTransactionCommand(
        s.userId,
        {
          type: "EXPENSE",
          amount: s.amount,
          currency: s.currency,
          // Midday UTC is the same calendar day in Chile all year round.
          occurredAt: new Date(day.getTime() + 12 * 3_600_000).toISOString(),
          bankAccountId: s.bankAccountId!,
          ...(s.cardId ? { cardId: s.cardId } : {}),
          ...(s.categoryId ? { categoryId: s.categoryId } : {}),
          description: s.label,
          recurringExpenseId: s.id,
        },
        generateRowId(),
        day,
      ),
    );
    return true;
  }

  /** Nothing here may throw: one series must not stop the rest. */
  private async reportFailure(series: RecurringExpense, error: unknown): Promise<void> {
    const { code, httpStatus } = error as { code?: unknown; httpStatus?: unknown };
    const known = typeof code === "string" && typeof httpStatus === "number";
    this.logger.warn(
      `Fixed expense ${series.id} not recorded: ${known ? code : (error as Error).name}`,
    );
    try {
      await this.repo.setAutoRecordError(
        series.userId,
        series.id,
        known ? (code as string) : "INTERNAL_ERROR",
      );
    } catch {
      this.logger.warn(`Could not save why fixed expense ${series.id} failed`);
    }
  }
}
