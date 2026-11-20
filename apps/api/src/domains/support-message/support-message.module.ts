import { Module } from "@nestjs/common";
import { CqrsModule } from "@nestjs/cqrs";
import { JwtModule } from "@nestjs/jwt";

import { JwtAuthGuard } from "../../infra/auth/jwt-auth.guard";
import { IdempotencyRecordDataModule } from "../idempotency-record/idempotency-record.data.module";
import { SessionDataModule } from "../session/session.data.module";
import { UserDataModule } from "../user/user.data.module";
import { CreateSupportMessageHandler } from "./application/commands/create-support-message.handler";
import { RemoveSupportMessageHandler } from "./application/commands/remove-support-message.handler";
import {
  NotifyPendingSupportMessagesHandler,
  PurgeAnsweredHelpMessagesHandler,
} from "./application/commands/support-message-maintenance.handlers";
import { NotifyTeamListener } from "./application/listeners/notify-team.listener";
import { ListSupportMessagesQueryHandler } from "./application/queries/list-support-messages.handler";
import { SupportTeamNotifier } from "./application/support-team-notifier";
import { SupportMessagesController } from "./presentation/support-messages.controller";
import { SupportMessageDataModule } from "./support-message.data.module";

/**
 * Orchestration module for support messages (specs/042). Writes only its own table; reads the
 * caller's session label, their contact and the idempotency reservations through those tables'
 * leaf data modules.
 */
@Module({
  imports: [
    CqrsModule,
    JwtModule.register({}),
    SupportMessageDataModule,
    IdempotencyRecordDataModule,
    SessionDataModule,
    UserDataModule,
  ],
  controllers: [SupportMessagesController],
  providers: [
    CreateSupportMessageHandler,
    RemoveSupportMessageHandler,
    ListSupportMessagesQueryHandler,
    PurgeAnsweredHelpMessagesHandler,
    NotifyPendingSupportMessagesHandler,
    SupportTeamNotifier,
    NotifyTeamListener,
    JwtAuthGuard,
  ],
})
export class SupportMessageModule {}
