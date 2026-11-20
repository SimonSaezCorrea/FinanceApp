import { support } from "@finance/contracts";

import type { SupportMessageRecord } from "../domain/support-message";

/** One mapping for every response, so the list and the create answer can't drift. */
export function toSupportMessageDto(record: SupportMessageRecord): support.SupportMessage {
  return {
    id: record.id,
    type: record.type,
    class: support.messageClass(record.type),
    status: record.status,
    subject: record.subject,
    body: record.body,
    technical: record.technical,
    createdAt: record.createdAt.toISOString(),
    answeredAt: record.answeredAt?.toISOString() ?? null,
  };
}
