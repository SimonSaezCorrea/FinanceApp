import { z } from "zod";

import { rowId } from "../common/row-id";

/**
 * Support messages (specs/042): a person writes to the team from the app — help, an idea, a
 * change request, a bug report or something else — and follows it in "Mis mensajes". The team
 * gets an email; the state is changed by the team outside the app for now.
 */

export const SUPPORT_SUBJECT_MAX = 120;
export const SUPPORT_BODY_MAX = 4000;
/** At most this many messages per person in any 24 hours. */
export const SUPPORT_DAILY_LIMIT = 5;
/** A HELP message is deleted this long after it was answered. */
export const SUPPORT_HELP_RETENTION_MONTHS = 6;

export const supportMessageType = z.enum([
  "SUPPORT",
  "ADVICE",
  "CHANGE_REQUEST",
  "BUG_REPORT",
  "OTHER",
]);
export type SupportMessageType = z.infer<typeof supportMessageType>;

export const supportMessageClass = z.enum(["PRODUCT", "HELP"]);
export type SupportMessageClass = z.infer<typeof supportMessageClass>;

export const supportMessageStatus = z.enum(["RECEIVED", "IN_REVIEW", "ANSWERED"]);
export type SupportMessageStatus = z.infer<typeof supportMessageStatus>;

export const supportErrorKind = z.enum(["CRASH", "SERVER", "NOT_FOUND"]);
export type SupportErrorKind = z.infer<typeof supportErrorKind>;

const PRODUCT_TYPES: ReadonlySet<SupportMessageType> = new Set([
  "BUG_REPORT",
  "CHANGE_REQUEST",
  "ADVICE",
]);

/**
 * PRODUCT messages (bugs, change requests, ideas) are kept for good, without any link to the
 * person once the message or the account is deleted; HELP messages (support, other) are deleted.
 * Derived, never stored: the type is the one source of truth.
 */
export function messageClass(type: SupportMessageType): SupportMessageClass {
  return PRODUCT_TYPES.has(type) ? "PRODUCT" : "HELP";
}

/**
 * Where in the app: the route without query or hash, every id replaced by `:id`. Only lower-case
 * words, hyphens and `:id` segments — no digits — so nothing that could be an amount, an account
 * number or an id ever travels in it.
 */
export const SUPPORT_SECTION_PATTERN = /^\/(?:(?:[a-z][a-z-]*|:id)(?:\/(?:[a-z][a-z-]*|:id))*)?$/;
export const SUPPORT_APP_VERSION_PATTERN = /^v\d+\.\d+$/;
export const SUPPORT_ERROR_CODE_PATTERN = /^[A-Z][A-Z0-9_]{0,63}$/;

export const supportTechnicalInputSchema = z
  .object({
    section: z.string().max(120).regex(SUPPORT_SECTION_PATTERN),
    appVersion: z.string().regex(SUPPORT_APP_VERSION_PATTERN).nullable(),
    error: z
      .object({
        kind: supportErrorKind,
        code: z.string().regex(SUPPORT_ERROR_CODE_PATTERN).optional(),
      })
      .strict()
      .optional(),
  })
  .strict();

const text = (max: number) => z.string().trim().min(1).max(max);

/** `POST /support/messages`. The browser is added by the server from the caller's session. */
export const createSupportMessageSchema = z
  .object({
    type: supportMessageType,
    subject: text(SUPPORT_SUBJECT_MAX),
    body: text(SUPPORT_BODY_MAX),
    /** `null` = the person chose not to include technical data. */
    technical: supportTechnicalInputSchema.nullable(),
  })
  .strict();
export type CreateSupportMessageRequest = z.infer<typeof createSupportMessageSchema>;

export const supportTechnicalSchema = z.object({
  section: z.string().nullable(),
  appVersion: z.string().nullable(),
  browser: z.string().nullable(),
  errorKind: supportErrorKind.nullable(),
  errorCode: z.string().nullable(),
});
export type SupportTechnical = z.infer<typeof supportTechnicalSchema>;

export const supportMessageSchema = z.object({
  id: rowId,
  type: supportMessageType,
  class: supportMessageClass,
  status: supportMessageStatus,
  subject: z.string(),
  body: z.string(),
  /** `null` when no technical data was included. */
  technical: supportTechnicalSchema.nullable(),
  createdAt: z.string(),
  answeredAt: z.string().nullable(),
});
export type SupportMessage = z.infer<typeof supportMessageSchema>;

export const listSupportMessagesResponseSchema = z.object({
  items: z.array(supportMessageSchema),
});
export type ListSupportMessagesResponse = z.infer<typeof listSupportMessagesResponseSchema>;

export const supportMessageParamsSchema = z.object({ id: rowId }).strict();
