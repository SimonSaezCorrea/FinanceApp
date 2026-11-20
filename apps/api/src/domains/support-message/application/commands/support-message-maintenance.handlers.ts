import { Inject, Injectable, Logger } from "@nestjs/common";
import { CommandHandler, EventBus } from "@nestjs/cqrs";

import { BaseCommandHandler, type HandleResult } from "../../../../infra/cqrs/base-command.handler";
import {
  SUPPORT_MESSAGE_REPOSITORY,
  type SupportMessageRepositoryPort,
} from "../../domain/ports/support-message.repository.port";
import { helpRetentionCutoff } from "../../domain/support-message";
import { SupportTeamNotifier } from "../support-team-notifier";
import {
  NotifyPendingSupportMessagesCommand,
  PurgeAnsweredHelpMessagesCommand,
} from "./support-message.commands";

/** A failed notice is retried this many times in all; past that it is left for a person. */
export const SUPPORT_NOTIFY_MAX_ATTEMPTS = 5;
/** A notice younger than this is left alone: the first attempt may still be running. */
const NOTIFY_GRACE_MS = 10 * 60 * 1000;
const NOTIFY_BATCH = 100;

/** FR-016: HELP messages answered more than six months ago are deleted. Returns how many. */
@Injectable()
@CommandHandler(PurgeAnsweredHelpMessagesCommand)
export class PurgeAnsweredHelpMessagesHandler extends BaseCommandHandler<
  PurgeAnsweredHelpMessagesCommand,
  number
> {
  constructor(
    eventBus: EventBus,
    @Inject(SUPPORT_MESSAGE_REPOSITORY) private readonly repo: SupportMessageRepositoryPort,
  ) {
    super(eventBus);
  }

  protected async loadContext(): Promise<void> {}

  protected async handle(): Promise<HandleResult<number>> {
    const count = await this.repo.purgeAnsweredHelpBefore(helpRetentionCutoff(new Date()));
    return { result: count, events: [] };
  }
}

/** FR-008: retries the team notices that failed (none outside production). Returns how many went. */
@Injectable()
@CommandHandler(NotifyPendingSupportMessagesCommand)
export class NotifyPendingSupportMessagesHandler extends BaseCommandHandler<
  NotifyPendingSupportMessagesCommand,
  number
> {
  private readonly logger = new Logger(NotifyPendingSupportMessagesHandler.name);

  constructor(
    eventBus: EventBus,
    @Inject(SUPPORT_MESSAGE_REPOSITORY) private readonly repo: SupportMessageRepositoryPort,
    private readonly notifier: SupportTeamNotifier,
  ) {
    super(eventBus);
  }

  protected async loadContext(): Promise<void> {}

  protected async handle(): Promise<HandleResult<number>> {
    if (!this.notifier.available) return { result: 0, events: [] };
    const pending = await this.repo.listPendingNotification(
      new Date(Date.now() - NOTIFY_GRACE_MS),
      SUPPORT_NOTIFY_MAX_ATTEMPTS,
      NOTIFY_BATCH,
    );
    let sent = 0;
    for (const message of pending) {
      if ((await this.notifier.notify(message.id)) === "sent") sent++;
    }
    if (pending.length > 0) this.logger.log(`support notices retried: ${sent}/${pending.length}`);
    return { result: sent, events: [] };
  }
}
