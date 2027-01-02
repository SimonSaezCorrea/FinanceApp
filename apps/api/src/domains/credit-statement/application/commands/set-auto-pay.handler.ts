import { Inject, Injectable } from "@nestjs/common";
import { CommandHandler, EventBus } from "@nestjs/cqrs";

import { BaseCommandHandler, type HandleResult } from "../../../../infra/cqrs/base-command.handler";
import type { BankAccount } from "../../../bank-account/domain/bank-account.aggregate";
import { AccountNotFoundError } from "../../../bank-account/domain/errors";
import {
  BANK_ACCOUNT_REPOSITORY,
  type BankAccountRepositoryPort,
} from "../../../bank-account/domain/ports/bank-account.repository.port";
import {
  BILLING_SETTINGS_REPOSITORY,
  type BillingSettingsRepositoryPort,
} from "../../../billing-settings/domain/ports/billing-settings.repository.port";
import { AutoPayNotAllowedError } from "../../domain/errors";
import {
  CREDIT_STATEMENT_REPOSITORY,
  type CreditStatementRepositoryPort,
} from "../../domain/ports/credit-statement.repository.port";
import { assertAutoPaySource } from "../auto-pay-source";
import { SetAutoPayCommand } from "./set-auto-pay.command";

/**
 * Retry-safe (Constitution VII, form (a)): it writes an absolute state. Choosing another source
 * keeps "since when", so a statement that was going to pay itself still does — from the new one.
 */
@Injectable()
@CommandHandler(SetAutoPayCommand)
export class SetAutoPayHandler extends BaseCommandHandler<SetAutoPayCommand, void, BankAccount> {
  constructor(
    eventBus: EventBus,
    @Inject(BANK_ACCOUNT_REPOSITORY) private readonly accounts: BankAccountRepositoryPort,
    @Inject(BILLING_SETTINGS_REPOSITORY) private readonly billing: BillingSettingsRepositoryPort,
    @Inject(CREDIT_STATEMENT_REPOSITORY) private readonly statements: CreditStatementRepositoryPort,
  ) {
    super(eventBus);
  }

  protected async loadContext(command: SetAutoPayCommand): Promise<BankAccount> {
    const card = await this.accounts.findById(command.userId, command.accountId);
    if (!card) throw new AccountNotFoundError();
    if (card.type !== "CREDIT_CARD") throw new AutoPayNotAllowedError();
    return card;
  }

  protected async handle(
    command: SetAutoPayCommand,
    card: BankAccount,
  ): Promise<HandleResult<void>> {
    if (command.fromAccountId === null) {
      await this.billing.setAutoPay(card.id, null);
    } else {
      const source = await this.accounts.findById(command.userId, command.fromAccountId);
      if (!source) throw new AccountNotFoundError();
      assertAutoPaySource(card, source);
      await this.billing.setAutoPay(card.id, {
        fromAccountId: source.id,
        since: card.snapshot().autoPay?.since ?? new Date(),
      });
    }
    await this.statements.clearAutoPayErrors(card.id);
    return { result: undefined, events: [] };
  }
}
