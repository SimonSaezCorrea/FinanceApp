import type { support } from "@finance/contracts";

import { apiFetch } from "@finance/client";

/** Messages to the team (specs/042). */
export const supportApi = {
  list: () => apiFetch<support.ListSupportMessagesResponse>("/support/messages"),

  create: (body: support.CreateSupportMessageRequest, idempotencyKey: string) =>
    apiFetch<support.SupportMessage>("/support/messages", {
      method: "POST",
      body: JSON.stringify(body),
      idempotencyKey,
    }),

  remove: (id: string) => apiFetch<void>(`/support/messages/${id}`, { method: "DELETE" }),
};
