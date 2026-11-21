import { Inject, Injectable } from "@nestjs/common";
import { CommandHandler, EventBus } from "@nestjs/cqrs";

import { BaseCommandHandler, type HandleResult } from "../../../../infra/cqrs/base-command.handler";
import { USER_REPOSITORY, type UserRepositoryPort } from "../../domain/ports/user.repository.port";
import { MarkHelpSeenCommand } from "./mark-help-seen.command";

/**
 * Usage guide (spec 043): remembers, on the account, that the person opened a section's guide, so
 * its "unread" dot goes away on every device. The final state is "the section is in the set"
 * (Principle VII form a): the adapter appends it in ONE conditional UPDATE, so a repeat changes
 * nothing and two concurrent marks both stay. The aggregate is never loaded nor saved.
 */
@Injectable()
@CommandHandler(MarkHelpSeenCommand)
export class MarkHelpSeenHandler extends BaseCommandHandler<
  MarkHelpSeenCommand,
  void,
  MarkHelpSeenCommand
> {
  constructor(
    eventBus: EventBus,
    @Inject(USER_REPOSITORY) private readonly repo: UserRepositoryPort,
  ) {
    super(eventBus);
  }

  protected async loadContext(command: MarkHelpSeenCommand): Promise<MarkHelpSeenCommand> {
    return command;
  }

  protected async handle(): Promise<HandleResult<void>> {
    return { result: undefined, events: [] };
  }

  protected override async persist(command: MarkHelpSeenCommand): Promise<void> {
    await this.repo.addHelpSeen(command.userId, command.section);
  }
}
