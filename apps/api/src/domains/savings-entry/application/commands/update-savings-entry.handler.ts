import { Inject, Injectable } from "@nestjs/common";
import { CommandHandler, EventBus } from "@nestjs/cqrs";

import type { savings } from "@finance/contracts";

import type { HandleResult } from "../../../../infra/cqrs/base-command.handler";
import {
  BaseIdempotentCommandHandler,
  type CompleteFn,
} from "../../../../infra/cqrs/base-idempotent-command.handler";
import {
  IDEMPOTENCY_RECORD_REPOSITORY,
  type IdempotencyRecordRepositoryPort,
} from "../../../idempotency-record/domain/ports/idempotency-record.repository.port";
import { PrismaService } from "../../../../infra/prisma/prisma.service";
import { AccountNotFoundError } from "../../../bank-account/domain/errors";
import {
  BANK_ACCOUNT_REPOSITORY,
  type BankAccountRepositoryPort,
} from "../../../bank-account/domain/ports/bank-account.repository.port";
import { SavingsGoalNotFoundError } from "../../../savings-goal/domain/errors";
import {
  SAVINGS_GOAL_REPOSITORY,
  type SavingsGoalRepositoryPort,
} from "../../../savings-goal/domain/ports/savings-goal.repository.port";
import {
  SavingsEntryCurrencyMismatchError,
  SavingsEntryFromCreditAccountError,
  SavingsEntryGoalClosedError,
  SavingsEntryNotFoundError,
  SavingsEntryTitleRequiredError,
} from "../../domain/errors";
import { SavingsEntry } from "../../domain/savings-entry.aggregate";
import {
  SAVINGS_ENTRY_REPOSITORY,
  type SavingsEntryRepositoryPort,
} from "../../domain/ports/savings-entry.repository.port";
import { lockEntryForChange } from "../lock-entry";
import { UpdateSavingsEntryCommand } from "./update-savings-entry.command";

interface Context {
  entry: SavingsEntry;
  /** `null` = ahorro libre. */
  effectiveGoalTitle: string | null;
}

const MONEY_FIELDS = ["amount", "currency", "bankAccountId", "contributedAt"] as const;

/**
 * Corrects a contribution — retry-safe (Principle VII). It is a reservation, so
 * changing amount/account/date never moves a balance; it only checks that the
 * new account is the person's, not a credit card, and in the entry's currency.
 * Blocked entirely (`SAVINGS_GOAL_CLOSED`) while the entry's own goal is closed —
 * reopen it first.
 */
@Injectable()
@CommandHandler(UpdateSavingsEntryCommand)
export class UpdateSavingsEntryHandler extends BaseIdempotentCommandHandler<
  UpdateSavingsEntryCommand,
  savings.SavingsEntry,
  Context
> {
  protected readonly operation = "savingsEntry.update";
  protected override readonly successStatus = 200;

  constructor(
    eventBus: EventBus,
    @Inject(IDEMPOTENCY_RECORD_REPOSITORY) records: IdempotencyRecordRepositoryPort,
    @Inject(SAVINGS_ENTRY_REPOSITORY) private readonly repo: SavingsEntryRepositoryPort,
    @Inject(SAVINGS_GOAL_REPOSITORY) private readonly goals: SavingsGoalRepositoryPort,
    @Inject(BANK_ACCOUNT_REPOSITORY) private readonly accounts: BankAccountRepositoryPort,
    private readonly prisma: PrismaService,
  ) {
    super(eventBus, records);
  }

  protected requestBody(command: UpdateSavingsEntryCommand): unknown {
    return { id: command.id, ...command.input };
  }

  protected async loadContext(command: UpdateSavingsEntryCommand): Promise<Context> {
    const entry = await this.repo.findOne(command.userId, command.id);
    if (!entry) throw new SavingsEntryNotFoundError();

    const currentGoalId = entry.savingsGoalId;
    let effectiveGoalTitle: string | null = null;
    if (currentGoalId !== null) {
      const currentGoal = await this.goals.findOne(command.userId, currentGoalId);
      if (currentGoal?.snapshot().closedAt !== null) throw new SavingsEntryGoalClosedError();
      effectiveGoalTitle = currentGoal?.snapshot().title ?? null;
    }

    const { input } = command;
    if (input.savingsGoalId !== undefined) {
      if (input.savingsGoalId === null) {
        effectiveGoalTitle = null;
      } else {
        const goal = await this.goals.findOne(command.userId, input.savingsGoalId);
        if (!goal) throw new SavingsGoalNotFoundError();
        const goalSnap = goal.snapshot();
        if (goalSnap.closedAt !== null) throw new SavingsEntryGoalClosedError();
        if (goalSnap.currency !== (input.currency ?? entry.currency)) {
          throw new SavingsEntryCurrencyMismatchError();
        }
        effectiveGoalTitle = goalSnap.title;
      }
    }

    if (effectiveGoalTitle === null) {
      const effectiveTitle = input.title !== undefined ? input.title : entry.snapshot().title;
      if (!effectiveTitle?.trim()) throw new SavingsEntryTitleRequiredError();
    }

    return { entry, effectiveGoalTitle };
  }

  protected async handleIdempotent(
    command: UpdateSavingsEntryCommand,
    context: Context,
    complete: CompleteFn<savings.SavingsEntry>,
  ): Promise<HandleResult<savings.SavingsEntry>> {
    const { input, userId } = command;
    const touchesMoney = MONEY_FIELDS.some((f) => input[f] !== undefined);

    const result = await this.prisma.$transaction(async (tx) => {
      const entry = await lockEntryForChange(
        { entries: this.repo, goals: this.goals },
        tx,
        userId,
        context.entry,
        [input.savingsGoalId],
      );

      if (touchesMoney) {
        const newAccountId = input.bankAccountId ?? entry.bankAccountId;
        const newCurrency = input.currency ?? entry.currency;
        if (!newAccountId) throw new AccountNotFoundError();

        const newAccount = await this.accounts.findById(userId, newAccountId);
        if (!newAccount) throw new AccountNotFoundError();
        const newAccountSnap = newAccount.snapshot();
        if (newAccountSnap.type === "CREDIT_CARD") throw new SavingsEntryFromCreditAccountError();
        if (newAccountSnap.currency !== newCurrency) throw new SavingsEntryCurrencyMismatchError();
      }

      entry.applyUpdate({
        ...(input.savingsGoalId !== undefined ? { savingsGoalId: input.savingsGoalId } : {}),
        ...(input.amount !== undefined ? { amount: input.amount } : {}),
        ...(input.currency !== undefined ? { currency: input.currency } : {}),
        ...(input.contributedAt !== undefined
          ? { contributedAt: new Date(input.contributedAt) }
          : {}),
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.note !== undefined ? { note: input.note } : {}),
        ...(input.bankAccountId !== undefined ? { bankAccountId: input.bankAccountId } : {}),
      });

      const contract = entry.toContract();
      await this.repo.saveWithTx(tx, entry);
      await complete(tx, contract);
      return contract;
    });
    return { result, events: [] };
  }
}
