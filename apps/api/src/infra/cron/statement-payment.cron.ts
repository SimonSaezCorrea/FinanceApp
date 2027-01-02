import { Injectable, Logger } from "@nestjs/common";
import { CommandBus } from "@nestjs/cqrs";
import { Cron } from "@nestjs/schedule";

import { PayDueStatementsCommand } from "../../domains/credit-statement/application/commands/pay-due-statements.command";
import { CronSwitch } from "../config/cron.config";

/** At 09:20, 15:20 and 21:20 Chile time: pays the statements due today of the cards that pay
 * themselves. Ten minutes after the fixed expenses, so what they add to an account is already
 * there; the later runs retry what failed. Running it again never pays a statement twice. */
@Injectable()
export class StatementPaymentCron {
  private readonly logger = new Logger(StatementPaymentCron.name);

  constructor(
    private readonly commandBus: CommandBus,
    private readonly crons: CronSwitch,
  ) {}

  @Cron("20 9,15,21 * * *", { timeZone: "America/Santiago" })
  async run(): Promise<void> {
    if (!this.crons.enabled) return;
    // Logged, never thrown: a scheduler callback that rejects is an unhandled error.
    try {
      const paid = await this.commandBus.execute(new PayDueStatementsCommand());
      if (paid > 0) this.logger.log(`Paid ${paid} statement(s) automatically`);
    } catch (err: unknown) {
      this.logger.error(`Automatic statement payment failed: ${String(err)}`);
    }
  }
}
