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
import type { BankAccount } from "../../../bank-account/domain/bank-account.aggregate";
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
  SavingsEntryTitleRequiredError,
} from "../../domain/errors";
import { SavingsEntry, type PlannedSavingsEntry } from "../../domain/savings-entry.aggregate";
import {
  SAVINGS_ENTRY_REPOSITORY,
  type SavingsEntryRepositoryPort,
} from "../../domain/ports/savings-entry.repository.port";
import { CreateSavingsEntryCommand } from "./create-savings-entry.command";

interface Context {
  account: BankAccount;
}

/**
 * Registers an aporte — retry-safe (Constitution Principle VII form (c)). An aporte
 * is a RESERVATION: the money stays in `bankAccountId` (its balance never moves,
 * no movement is created); it only becomes "reserved in goals" there, which the
 * account shows apart from what is available. Verifies `bankAccountId` (a FK from
 * the body — Principle II) and `savingsGoalId` (also currency and closed state).
 */
@Injectable()
@CommandHandler(CreateSavingsEntryCommand)
export class CreateSavingsEntryHandler extends BaseIdempotentCommandHandler<
  CreateSavingsEntryCommand,
  savings.SavingsEntry,
  Context
> {
  protected readonly operation = "savingsEntry.create";
  protected override readonly successStatus = 201;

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

  protected requestBody(command: CreateSavingsEntryCommand): unknown {
    return command.input;
  }

  protected async loadContext(command: CreateSavingsEntryCommand): Promise<Context> {
    const { input } = command;

    const account = await this.accounts.findById(command.userId, input.bankAccountId);
    if (!account) throw new AccountNotFoundError();
    const accountSnap = account.snapshot();
    if (accountSnap.type === "CREDIT_CARD") throw new SavingsEntryFromCreditAccountError();
    if (accountSnap.currency !== input.currency) throw new SavingsEntryCurrencyMismatchError();

    if (input.savingsGoalId !== undefined) {
      const goal = await this.goals.findOne(command.userId, input.savingsGoalId);
      if (!goal) throw new SavingsGoalNotFoundError();
      const goalSnap = goal.snapshot();
      if (goalSnap.currency !== input.currency) throw new SavingsEntryCurrencyMismatchError();
      if (goalSnap.closedAt !== null) throw new SavingsEntryGoalClosedError();
    } else if (!input.title?.trim()) {
      // Ahorro libre has no goal to name it by — the UI already requires
      // this, but the server is the actual authority.
      throw new SavingsEntryTitleRequiredError();
    }

    return { account };
  }

  protected async handleIdempotent(
    command: CreateSavingsEntryCommand,
    context: Context,
    complete: CompleteFn<savings.SavingsEntry>,
  ): Promise<HandleResult<savings.SavingsEntry>> {
    const { input, userId } = command;
    const account = context.account.snapshot();

    const result = await this.prisma.$transaction(async (tx) => {
      // Locked and checked again inside the transaction (run-3): closing the goal locks the same
      // row, so a contribution can't land in a goal that closed after `loadContext` read it.
      if (command.input.savingsGoalId) {
        const goal = await this.goals.findOneForUpdateWithTx(
          tx,
          command.userId,
          command.input.savingsGoalId,
        );
        if (!goal) throw new SavingsGoalNotFoundError();
        if (goal.snapshot().closedAt !== null) throw new SavingsEntryGoalClosedError();
      }
      const plan: PlannedSavingsEntry = SavingsEntry.planCreation({
        savingsGoalId: input.savingsGoalId,
        amount: input.amount,
        currency: input.currency,
        contributedAt: new Date(input.contributedAt),
        title: input.title,
        note: input.note,
        bankAccountId: account.id,
      });
      const entry = await this.repo.createWithTx(tx, userId, plan);

      const contract = entry.toContract();
      await complete(tx, contract);
      return contract;
    });
    return { result, events: [] };
  }
}
