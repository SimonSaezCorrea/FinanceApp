import { Injectable } from "@nestjs/common";
import { EventsHandler, type IEventHandler } from "@nestjs/cqrs";

import { SupportMessageCreatedEvent } from "../../domain/events/support-message-created.event";
import { SupportTeamNotifier } from "../support-team-notifier";

/**
 * Observer (specs/042): a saved message is emailed to the team in the background. Events are
 * dispatched synchronously, so the work is started and not awaited — the request that saved the
 * message has already committed and must never wait for, or fail because of, the email.
 */
@Injectable()
@EventsHandler(SupportMessageCreatedEvent)
export class NotifyTeamListener implements IEventHandler<SupportMessageCreatedEvent> {
  constructor(private readonly notifier: SupportTeamNotifier) {}

  handle(event: SupportMessageCreatedEvent): void {
    void this.notifier.notify(event.messageId);
  }
}
