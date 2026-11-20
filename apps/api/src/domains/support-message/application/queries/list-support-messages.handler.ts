import { Inject, Injectable } from "@nestjs/common";
import { QueryHandler } from "@nestjs/cqrs";

import type { support } from "@finance/contracts";

import type { UserScopedCommand as UserScopedQuery } from "../../../../infra/cqrs/base-command.handler";
import { BaseQueryHandler } from "../../../../infra/cqrs/base-query.handler";
import {
  SUPPORT_MESSAGE_REPOSITORY,
  type SupportMessageRepositoryPort,
} from "../../domain/ports/support-message.repository.port";
import { toSupportMessageDto } from "../support-message-dto.mapper";

/** `GET /support/messages`: the person's messages, newest first (FR-011). */
export class ListSupportMessagesQuery implements UserScopedQuery {
  readonly scope = "user" as const;
  constructor(public readonly userId: string) {}
}

@Injectable()
@QueryHandler(ListSupportMessagesQuery)
export class ListSupportMessagesQueryHandler extends BaseQueryHandler<
  ListSupportMessagesQuery,
  support.ListSupportMessagesResponse
> {
  constructor(
    @Inject(SUPPORT_MESSAGE_REPOSITORY) private readonly repo: SupportMessageRepositoryPort,
  ) {
    super();
  }

  protected async loadContext(): Promise<void> {}

  protected async handle(
    query: ListSupportMessagesQuery,
  ): Promise<support.ListSupportMessagesResponse> {
    const records = await this.repo.listForUser(query.userId);
    return { items: records.map(toSupportMessageDto) };
  }
}
