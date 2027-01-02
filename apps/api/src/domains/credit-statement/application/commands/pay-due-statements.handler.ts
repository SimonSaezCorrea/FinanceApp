import { Inject, Injectable, Logger } from "@nestjs/common";
import { CommandBus, CommandHandler, EventBus } from "@nestjs/cqrs";

import { BaseCommandHandler, type HandleResult } from "../../../../infra/cqrs/base-command.handler";
import { generateRowId } from "../../../../infra/id/generate-row-id";
import {
  BANK_ACCOUNT_REPOSITORY,
  type BankAccountRepositoryPort,
} from "../../../bank-account/domain/ports/bank-account.repository.port";
import type { AutoPaySettings } from "../../../billing-settings/domain/billing-settings.entity";
import {
  BILLING_SETTINGS_REPOSITORY,
  type BillingSettingsRepositoryPort,
} from "../../../billing-settings/domain/ports/billing-settings.repository.port";
import { autoPaymentDate, autoPayStatus, isDueDay } from "../../domain/auto-pay";
import {
  CREDIT_STATEMENT_REPOSITORY,
  type CreditStatementRepositoryPort,
} from "../../domain/ports/credit-statement.repository.port";
import { PayCreditStatementCommand } from "./pay-credit-statement.command";
import { PayDueStatementsCommand } from "./pay-due-statements.command";

const ONE_DAY_MS = 24 * 3_600_000;

/** Nothing failed: there was nothing left to pay, or somebody else got there first. */
const NOT_A_FAILURE = new Set(["NOTHING_TO_PAY", "STATEMENT_ALREADY_PAID", "AUTOPAY_NOT_DUE"]);

/**
 * One payment at a time; a statement that can't be paid keeps the reason (`autoPayError`, shown in
 * the app) and is tried again on the next run, and the others go on. Running it again, twice at
 * once or next to a payment by hand records one payment: `PayCreditStatementHandler` decides with
 * the statement locked.
 */
@Injectable()
@CommandHandler(PayDueStatementsCommand)
export class PayDueStatementsHandler extends BaseCommandHandler<
  PayDueStatementsCommand,
  number,
  null
> {
  private readonly logger = new Logger(PayDueStatementsHandler.name);

  constructor(
    eventBus: EventBus,
    private readonly commandBus: CommandBus,
    @Inject(BILLING_SETTINGS_REPOSITORY) private readonly billing: BillingSettingsRepositoryPort,
    @Inject(BANK_ACCOUNT_REPOSITORY) private readonly accounts: BankAccountRepositoryPort,
    @Inject(CREDIT_STATEMENT_REPOSITORY) private readonly statements: CreditStatementRepositoryPort,
  ) {
    super(eventBus);
  }

  protected async loadContext(): Promise<null> {
    return null;
  }

  protected async handle({ now }: PayDueStatementsCommand): Promise<HandleResult<number>> {
    let paid = 0;
    for (const card of await this.billing.listAutoPay()) {
      try {
        paid += await this.payCard(card, now);
      } catch (error) {
        this.logger.warn(`Automatic payment of ${card.accountId} failed: ${nameOf(error)}`);
      }
    }
    return { result: paid, events: [] };
  }

  private async payCard(
    card: AutoPaySettings & { accountId: string; userId: string },
    now: Date,
  ): Promise<number> {
    // `dueDate` is the end of its day, so today's is still ahead: read one day further and let
    // `isDueDay` decide by calendar day.
    const until = new Date(now.getTime() + ONE_DAY_MS);
    const due = (await this.statements.listUnpaidDue([card.accountId], until)).filter((s) =>
      isDueDay(s.dueDate!, now),
    );
    if (due.length === 0) return 0;
    const account = await this.accounts.findById(card.userId, card.accountId);
    if (!account) return 0;
    let paid = 0;
    for (const statement of due) {
      const status = autoPayStatus(statement, card, account.snapshot().currency);
      if (status === "NO_SOURCE") {
        await this.statements.setAutoPayError(statement.id, "AUTOPAY_SOURCE_MISSING");
      }
      if (status !== "SCHEDULED") continue;
      try {
        await this.commandBus.execute(
          new PayCreditStatementCommand(
            card.userId,
            card.accountId,
            statement.id,
            card.fromAccountId!,
            // A new one each time: a fixed key would answer with the payment that was undone
            // instead of paying again.
            generateRowId(),
            undefined,
            autoPaymentDate(statement.dueDate!),
            undefined,
            undefined,
            now,
          ),
        );
        paid++;
      } catch (error) {
        const code = codeOf(error);
        if (code && NOT_A_FAILURE.has(code)) continue;
        this.logger.warn(`Statement ${statement.id} not paid: ${code ?? nameOf(error)}`);
        await this.statements.setAutoPayError(statement.id, code ?? "INTERNAL_ERROR");
      }
    }
    return paid;
  }
}

/** Only a rule's own code is shown to the person. */
function codeOf(error: unknown): string | null {
  const { code, httpStatus } = error as { code?: unknown; httpStatus?: unknown };
  return typeof code === "string" && typeof httpStatus === "number" ? code : null;
}

function nameOf(error: unknown): string {
  return error instanceof Error ? error.name : "unknown error";
}
