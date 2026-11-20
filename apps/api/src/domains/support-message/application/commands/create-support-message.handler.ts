import { Inject, Injectable } from "@nestjs/common";
import { CommandHandler, EventBus } from "@nestjs/cqrs";

import { support } from "@finance/contracts";

import type { HandleResult } from "../../../../infra/cqrs/base-command.handler";
import {
  BaseIdempotentCommandHandler,
  type CompleteFn,
} from "../../../../infra/cqrs/base-idempotent-command.handler";
import { PrismaService } from "../../../../infra/prisma/prisma.service";
import {
  IDEMPOTENCY_RECORD_REPOSITORY,
  type IdempotencyRecordRepositoryPort,
} from "../../../idempotency-record/domain/ports/idempotency-record.repository.port";
import {
  SESSION_DEVICE,
  type SessionDevicePort,
} from "../../../session/domain/ports/session-device.port";
import { SupportMessageLimitError } from "../../domain/errors";
import { SupportMessageCreatedEvent } from "../../domain/events/support-message-created.event";
import {
  SUPPORT_MESSAGE_REPOSITORY,
  type SupportMessageRepositoryPort,
} from "../../domain/ports/support-message.repository.port";
import { SUPPORT_LIMIT_WINDOW_MS, planSupportMessage } from "../../domain/support-message";
import { toSupportMessageDto } from "../support-message-dto.mapper";
import { CreateSupportMessageCommand } from "./support-message.commands";

export const SUPPORT_MESSAGE_CREATE_OPERATION = "supportMessage.create";

interface Context {
  browser: string | null;
}

/**
 * Saves a message to the team (specs/042 FR-007..FR-010).
 *
 * Retry safety (Principle VII, form (c)): the client's `Idempotency-Key` — two identical bug
 * reports are legitimately two messages, so identity is the key, never the content.
 *
 * Daily quota (FR-010, research.md R6): counted over this operation's idempotency reservations of
 * the last 24 hours, INSIDE the transaction, after this attempt's own reservation committed. So a
 * retry with the same key is one reservation (never counted twice), deleting a message leaves its
 * reservation (never returns quota), a refused attempt is released by the base (uses none), and
 * two simultaneous sends see each other — at worst both are refused, never a sixth accepted.
 *
 * The team is told by email AFTER the commit (`SupportMessageCreatedEvent`), so the message never
 * depends on the email (FR-008).
 */
@Injectable()
@CommandHandler(CreateSupportMessageCommand)
export class CreateSupportMessageHandler extends BaseIdempotentCommandHandler<
  CreateSupportMessageCommand,
  support.SupportMessage,
  Context
> {
  protected readonly operation = SUPPORT_MESSAGE_CREATE_OPERATION;
  protected override readonly successStatus = 201;

  constructor(
    eventBus: EventBus,
    @Inject(IDEMPOTENCY_RECORD_REPOSITORY)
    private readonly reservations: IdempotencyRecordRepositoryPort,
    @Inject(SUPPORT_MESSAGE_REPOSITORY) private readonly repo: SupportMessageRepositoryPort,
    @Inject(SESSION_DEVICE) private readonly sessions: SessionDevicePort,
    private readonly prisma: PrismaService,
  ) {
    super(eventBus, reservations);
  }

  protected requestBody(command: CreateSupportMessageCommand): unknown {
    return command.input;
  }

  protected async loadContext(command: CreateSupportMessageCommand): Promise<Context> {
    const browser = command.input.technical
      ? await this.sessions.deviceLabelOf(command.userId, command.sessionId)
      : null;
    return { browser };
  }

  protected async handleIdempotent(
    command: CreateSupportMessageCommand,
    context: Context,
    complete: CompleteFn<support.SupportMessage>,
  ): Promise<HandleResult<support.SupportMessage>> {
    const plan = planSupportMessage(command.userId, command.input, context.browser);

    const result = await this.prisma.$transaction(async (tx) => {
      const now = new Date();
      const recent = await this.reservations.recentForOperationWithTx(
        tx,
        command.userId,
        this.operation,
        new Date(now.getTime() - SUPPORT_LIMIT_WINDOW_MS),
      );
      if (recent.count > support.SUPPORT_DAILY_LIMIT) {
        const oldest = recent.oldest ?? now;
        throw new SupportMessageLimitError(new Date(oldest.getTime() + SUPPORT_LIMIT_WINDOW_MS));
      }
      const record = await this.repo.createWithTx(tx, plan);
      const dto = toSupportMessageDto(record);
      await complete(tx, dto);
      return dto;
    });

    return { result, events: [new SupportMessageCreatedEvent(result.id)] };
  }
}
