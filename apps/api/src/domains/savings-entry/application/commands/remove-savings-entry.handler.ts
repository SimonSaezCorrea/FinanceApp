import { Inject, Injectable } from "@nestjs/common";
import { CommandHandler, EventBus } from "@nestjs/cqrs";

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
import {
  SAVINGS_GOAL_REPOSITORY,
  type SavingsGoalRepositoryPort,
} from "../../../savings-goal/domain/ports/savings-goal.repository.port";
import { SavingsEntryGoalClosedError, SavingsEntryNotFoundError } from "../../domain/errors";
import type { SavingsEntry } from "../../domain/savings-entry.aggregate";
import {
  SAVINGS_ENTRY_REPOSITORY,
  type SavingsEntryRepositoryPort,
} from "../../domain/ports/savings-entry.repository.port";
import { lockEntryForChange } from "../lock-entry";
import { RemoveSavingsEntryCommand } from "./remove-savings-entry.command";

interface Context {
  entry: SavingsEntry;
}

/** Deletes a contribution: the reservation disappears and the money is simply
 * available again — the account's balance never moved, so nothing is reversed.
 * Blocked (`SAVINGS_GOAL_CLOSED`) while the entry's own goal is closed. */
@Injectable()
@CommandHandler(RemoveSavingsEntryCommand)
export class RemoveSavingsEntryHandler extends BaseIdempotentCommandHandler<
  RemoveSavingsEntryCommand,
  void,
  Context
> {
  protected readonly operation = "savingsEntry.remove";
  protected override readonly successStatus = 204;

  constructor(
    eventBus: EventBus,
    @Inject(IDEMPOTENCY_RECORD_REPOSITORY) records: IdempotencyRecordRepositoryPort,
    @Inject(SAVINGS_ENTRY_REPOSITORY) private readonly repo: SavingsEntryRepositoryPort,
    @Inject(SAVINGS_GOAL_REPOSITORY) private readonly goals: SavingsGoalRepositoryPort,
    private readonly prisma: PrismaService,
  ) {
    super(eventBus, records);
  }

  protected requestBody(command: RemoveSavingsEntryCommand): unknown {
    return { id: command.id };
  }

  protected async loadContext(command: RemoveSavingsEntryCommand): Promise<Context> {
    const entry = await this.repo.findOne(command.userId, command.id);
    if (!entry) throw new SavingsEntryNotFoundError();
    if (entry.savingsGoalId !== null) {
      const goal = await this.goals.findOne(command.userId, entry.savingsGoalId);
      if (goal?.snapshot().closedAt !== null) throw new SavingsEntryGoalClosedError();
    }
    return { entry };
  }

  protected async handleIdempotent(
    command: RemoveSavingsEntryCommand,
    context: Context,
    complete: CompleteFn<void>,
  ): Promise<HandleResult<void>> {
    await this.prisma.$transaction(async (tx) => {
      const entry = await lockEntryForChange(
        { entries: this.repo, goals: this.goals },
        tx,
        command.userId,
        context.entry,
      );
      const ok = await this.repo.removeWithTx(tx, command.userId, command.id);
      if (!ok) throw new SavingsEntryNotFoundError();
      await complete(tx, undefined);
    });
    return { result: undefined, events: [] };
  }
}
