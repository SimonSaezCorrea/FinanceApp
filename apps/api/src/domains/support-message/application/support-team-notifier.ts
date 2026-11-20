import { Inject, Injectable, Logger } from "@nestjs/common";

import { EMAIL_SENDER, type EmailSenderPort } from "../../../infra/email/email-sender.port";
import type { EmailConfig } from "../../../infra/email/email.config";
import { EMAIL_CONFIG } from "../../../infra/email/email.tokens";
import { renderSupportMessage } from "../../../infra/email/templates/support-message";
import { generateRowId } from "../../../infra/id/generate-row-id";
import { USER_CONTACT, type UserContactPort } from "../../user/domain/ports/user-contact.port";
import {
  SUPPORT_MESSAGE_REPOSITORY,
  type SupportMessageRepositoryPort,
} from "../domain/ports/support-message.repository.port";

export type NotifyOutcome = "sent" | "skipped" | "failed";

/**
 * Tells the team about one message by email (specs/042 FR-008, research.md R7): to the support
 * inbox, the reply going to the person's CONFIRMED email (none otherwise). Used right after a
 * message is saved and by the daily retry. Never throws: a failure is counted on the message and
 * logged, and the message itself is never at risk.
 */
@Injectable()
export class SupportTeamNotifier {
  private readonly logger = new Logger(SupportTeamNotifier.name);

  constructor(
    @Inject(SUPPORT_MESSAGE_REPOSITORY) private readonly repo: SupportMessageRepositoryPort,
    @Inject(USER_CONTACT) private readonly contacts: UserContactPort,
    @Inject(EMAIL_SENDER) private readonly sender: EmailSenderPort,
    @Inject(EMAIL_CONFIG) private readonly config: EmailConfig,
  ) {}

  /** False outside production: notices stay pending and are not retried there. */
  get available(): boolean {
    return this.sender.available;
  }

  async notify(messageId: string): Promise<NotifyOutcome> {
    if (!this.sender.available) return "skipped";
    try {
      const message = await this.repo.findById(messageId);
      if (!message || message.teamNotifiedAt) return "skipped";
      const contact = message.userId ? await this.contacts.contactOf(message.userId) : null;
      const rendered = renderSupportMessage({
        siteUrl: this.config.publicSiteUrl,
        contact: this.config.replyTo,
        messageId: message.id,
        type: message.type,
        subject: message.subject,
        body: message.body,
        createdAt: message.createdAt,
        sender: { name: contact?.name ?? null, email: contact?.confirmedEmail ?? null },
        technical: message.technical,
      });
      await this.sender.send({
        id: generateRowId(),
        kind: "support-message",
        to: this.config.supportInbox,
        locale: "es",
        ...rendered,
        ...(contact?.confirmedEmail ? { replyTo: contact.confirmedEmail } : {}),
      });
      await this.repo.markNotified(message.id, new Date());
      return "sent";
    } catch (err) {
      this.logger.error(`Support notice for ${messageId} failed: ${String(err)}`);
      await this.repo.recordNotifyFailure(messageId).catch(() => undefined);
      return "failed";
    }
  }
}
