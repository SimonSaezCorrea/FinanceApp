import type { PlannedSupportMessage, SupportMessageRecord } from "../support-message";

export const SUPPORT_MESSAGE_REPOSITORY = Symbol("SUPPORT_MESSAGE_REPOSITORY");

/**
 * The `support-message` table (specs/042). Every per-person read and write is scoped by `userId`
 * in the query itself; the `system` ones (notify, purge) serve the maintenance cron.
 */
export interface SupportMessageRepositoryPort {
  createWithTx(tx: unknown, plan: PlannedSupportMessage): Promise<SupportMessageRecord>;
  /** The person's messages, newest first. */
  listForUser(userId: string): Promise<SupportMessageRecord[]>;
  /** One of the person's messages, or null. */
  findOwned(userId: string, id: string): Promise<SupportMessageRecord | null>;
  /** Deletes one of the person's messages. False when it isn't theirs (or already gone). */
  deleteOwned(userId: string, id: string): Promise<boolean>;
  /** Unlinks one of the person's messages from them (PRODUCT). False when it isn't theirs. */
  anonymizeOwned(userId: string, id: string): Promise<boolean>;
  /** Account deletion: drops the person's HELP messages, in the deletion's transaction. The
   * PRODUCT ones lose `userId` by the FK's `SetNull` when the user row goes. */
  deleteHelpForUserWithTx(tx: unknown, userId: string): Promise<number>;
  /** System: a message by id, for the team notice. */
  findById(id: string): Promise<SupportMessageRecord | null>;
  /** System: messages whose team notice is still pending, oldest first. */
  listPendingNotification(
    createdBefore: Date,
    maxAttempts: number,
    limit: number,
  ): Promise<SupportMessageRecord[]>;
  markNotified(id: string, at: Date): Promise<void>;
  recordNotifyFailure(id: string): Promise<void>;
  /** System: deletes HELP messages answered before `cutoff`. Returns how many. */
  purgeAnsweredHelpBefore(cutoff: Date): Promise<number>;
}
