import { Module } from "@nestjs/common";

import { SUPPORT_MESSAGE_REPOSITORY } from "./domain/ports/support-message.repository.port";
import { PrismaSupportMessageRepository } from "./infrastructure/prisma-support-message.repository";

/**
 * Leaf data module for the `support-message` table (specs/042): only its port→adapter binding,
 * importing no other domain — `user` composes it for account deletion.
 */
@Module({
  providers: [{ provide: SUPPORT_MESSAGE_REPOSITORY, useClass: PrismaSupportMessageRepository }],
  exports: [SUPPORT_MESSAGE_REPOSITORY],
})
export class SupportMessageDataModule {}
