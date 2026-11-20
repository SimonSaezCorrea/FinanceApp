import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  Param,
  Post,
  UseGuards,
} from "@nestjs/common";
import { CommandBus, QueryBus } from "@nestjs/cqrs";

import { idempotency, support } from "@finance/contracts";

import { CurrentUser, type AuthUser } from "../../../infra/auth/current-user.decorator";
import { JwtAuthGuard } from "../../../infra/auth/jwt-auth.guard";
import { requireIdempotencyKey } from "../../../infra/http/idempotency-key";
import { ZodParamsPipe } from "../../../infra/http/zod-params.pipe";
import { ZodValidationPipe } from "../../../infra/http/zod-validation.pipe";
import {
  CreateSupportMessageCommand,
  RemoveSupportMessageCommand,
} from "../application/commands/support-message.commands";
import { ListSupportMessagesQuery } from "../application/queries/list-support-messages.handler";

/** Facade for support messages (specs/042): request → command/query, never a rule of its own. */
@Controller("support/messages")
@UseGuards(JwtAuthGuard)
export class SupportMessagesController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
  ) {}

  @Get()
  list(@CurrentUser() user: AuthUser): Promise<support.ListSupportMessagesResponse> {
    return this.queryBus.execute(new ListSupportMessagesQuery(user.id));
  }

  @Post()
  @HttpCode(201)
  create(
    @CurrentUser() user: AuthUser,
    @Headers(idempotency.IDEMPOTENCY_HEADER) rawIdempotencyKey: unknown,
    @Body(new ZodValidationPipe(support.createSupportMessageSchema))
    body: support.CreateSupportMessageRequest,
  ): Promise<support.SupportMessage> {
    const idempotencyKey = requireIdempotencyKey(rawIdempotencyKey);
    return this.commandBus.execute(
      new CreateSupportMessageCommand(user.id, user.sessionId, idempotencyKey, body),
    );
  }

  @Delete(":id")
  @HttpCode(204)
  remove(
    @CurrentUser() user: AuthUser,
    @Param(new ZodParamsPipe(support.supportMessageParamsSchema)) params: { id: string },
  ): Promise<void> {
    return this.commandBus.execute(new RemoveSupportMessageCommand(user.id, params.id));
  }
}
