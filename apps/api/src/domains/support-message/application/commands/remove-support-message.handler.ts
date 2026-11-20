import { Inject, Injectable } from "@nestjs/common";
import { CommandHandler, EventBus } from "@nestjs/cqrs";

import { BaseCommandHandler, type HandleResult } from "../../../../infra/cqrs/base-command.handler";
import { SupportMessageNotFoundError } from "../../domain/errors";
import {
  SUPPORT_MESSAGE_REPOSITORY,
  type SupportMessageRepositoryPort,
} from "../../domain/ports/support-message.repository.port";
import { isHelp } from "../../domain/support-message";
import { RemoveSupportMessageCommand } from "./support-message.commands";

/**
 * The person deletes one of their messages (FR-020): a HELP message is deleted, a PRODUCT one is
 * kept without any link to them — the same result as deleting the account. Retry safety (Principle
 * VII, form (a)): either way the message stops being theirs, so a second attempt finds nothing and
 * answers `SUPPORT_MESSAGE_NOT_FOUND`. It never returns quota (the limit counts reservations).
 */
@Injectable()
@CommandHandler(RemoveSupportMessageCommand)
export class RemoveSupportMessageHandler extends BaseCommandHandler<
  RemoveSupportMessageCommand,
  void
> {
  constructor(
    eventBus: EventBus,
    @Inject(SUPPORT_MESSAGE_REPOSITORY) private readonly repo: SupportMessageRepositoryPort,
  ) {
    super(eventBus);
  }

  protected async loadContext(): Promise<void> {}

  protected async handle(command: RemoveSupportMessageCommand): Promise<HandleResult<void>> {
    const message = await this.repo.findOwned(command.userId, command.id);
    if (!message) throw new SupportMessageNotFoundError();
    const done = isHelp(message.type)
      ? await this.repo.deleteOwned(command.userId, command.id)
      : await this.repo.anonymizeOwned(command.userId, command.id);
    if (!done) throw new SupportMessageNotFoundError();
    return { result: undefined, events: [] };
  }
}
