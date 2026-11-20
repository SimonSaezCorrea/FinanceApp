import { support } from "@finance/contracts";

export type SupportMessageType = support.SupportMessageType;
export type SupportMessageStatus = support.SupportMessageStatus;
export type SupportErrorKind = support.SupportErrorKind;

/** Technical data stored with a message (specs/042 R4). All optional, never amounts. */
export interface SupportTechnicalData {
  section: string | null;
  appVersion: string | null;
  browser: string | null;
  errorKind: SupportErrorKind | null;
  errorCode: string | null;
}

/** A support message as stored. No name, email, RUT or IP: the reply address is read from the
 * user when the team is notified. `userId` null = a PRODUCT message whose person let it go. */
export interface SupportMessageRecord {
  id: string;
  userId: string | null;
  type: SupportMessageType;
  subject: string;
  body: string;
  status: SupportMessageStatus;
  answeredAt: Date | null;
  technical: SupportTechnicalData | null;
  teamNotifiedAt: Date | null;
  notifyAttempts: number;
  createdAt: Date;
}

/** What creating a message writes. */
export interface PlannedSupportMessage {
  userId: string;
  type: SupportMessageType;
  subject: string;
  body: string;
  technical: SupportTechnicalData | null;
}

/** PRODUCT messages outlive their person (anonymous), HELP ones are deleted (FR-013). */
export function isHelp(type: SupportMessageType): boolean {
  return support.messageClass(type) === "HELP";
}

/**
 * Builds what is stored from a validated request plus the session's device label. Technical data
 * the person chose not to include stays null, browser included.
 */
export function planSupportMessage(
  userId: string,
  input: support.CreateSupportMessageRequest,
  browser: string | null,
): PlannedSupportMessage {
  const t = input.technical;
  return {
    userId,
    type: input.type,
    subject: input.subject,
    body: input.body,
    technical: t
      ? {
          section: t.section,
          appVersion: t.appVersion,
          browser,
          errorKind: t.error?.kind ?? null,
          errorCode: t.error?.code ?? null,
        }
      : null,
  };
}

/** The window the daily quota counts over (FR-010). */
export const SUPPORT_LIMIT_WINDOW_MS = 24 * 60 * 60 * 1000;

/** When a HELP message answered before this instant is deleted (FR-016). */
export function helpRetentionCutoff(now: Date): Date {
  const cutoff = new Date(now);
  cutoff.setUTCMonth(cutoff.getUTCMonth() - support.SUPPORT_HELP_RETENTION_MONTHS);
  return cutoff;
}
