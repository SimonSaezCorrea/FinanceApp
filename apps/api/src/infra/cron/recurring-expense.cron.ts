import { Injectable, Logger } from "@nestjs/common";
import { CommandBus } from "@nestjs/cqrs";
import { Cron } from "@nestjs/schedule";

import { RecordDueRecurringExpensesCommand } from "../../domains/recurring-expense/application/commands/record-due-recurring-expenses.command";
import { CronSwitch } from "../config/cron.config";

/** At 09:10, 15:10 and 21:10 Chile time: records the fixed expenses due today. The first run does
 * the work (movements are dated midday UTC, already past by then); the later ones pick up a series
 * created during the day and retry what failed. Running it again never records a date twice. */
@Injectable()
export class RecurringExpenseCron {
  private readonly logger = new Logger(RecurringExpenseCron.name);

  constructor(
    private readonly commandBus: CommandBus,
    private readonly crons: CronSwitch,
  ) {}

  @Cron("10 9,15,21 * * *", { timeZone: "America/Santiago" })
  async run(): Promise<void> {
    if (!this.crons.enabled) return;
    // Logged, never thrown: a scheduler callback that rejects is an unhandled error.
    try {
      const recorded = await this.commandBus.execute(new RecordDueRecurringExpensesCommand());
      if (recorded > 0) this.logger.log(`Recorded ${recorded} fixed expense(s)`);
    } catch (err: unknown) {
      this.logger.error(`Recording fixed expenses failed: ${String(err)}`);
    }
  }
}
