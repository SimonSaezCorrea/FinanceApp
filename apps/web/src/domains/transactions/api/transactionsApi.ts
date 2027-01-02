import type { transactions } from "@finance/contracts";

import { apiFetch } from "@finance/client";

function toQuery(filters: transactions.TransactionFilters = {}): string {
  const params = new URLSearchParams();
  if (filters.type) params.set("type", filters.type);
  if (filters.bankAccountId) params.set("bankAccountId", filters.bankAccountId);
  if (filters.cardId) params.set("cardId", filters.cardId);
  if (filters.creditStatementId) params.set("creditStatementId", filters.creditStatementId);
  if (filters.recurringExpenseId) params.set("recurringExpenseId", filters.recurringExpenseId);
  if (filters.from) params.set("from", filters.from);
  if (filters.to) params.set("to", filters.to);
  if (filters.categoryId) params.set("categoryId", filters.categoryId);
  // A custom field and ONE predicate on it (specs/036).
  if (filters.cf) {
    params.set("cf", filters.cf);
    if (filters.cfv !== undefined) params.set("cfv", filters.cfv);
    if (filters.cfEmpty) params.set("cfEmpty", filters.cfEmpty);
    if (filters.cfHasValue) params.set("cfHasValue", filters.cfHasValue);
    if (filters.cfText) params.set("cfText", filters.cfText);
    if (filters.cfMin) params.set("cfMin", filters.cfMin);
    if (filters.cfMax) params.set("cfMax", filters.cfMax);
  }
  // Only what a field applies to (selection mode's bulk field), independent of `cf`.
  if (filters.inScopeOf) params.set("inScopeOf", filters.inScopeOf);
  if (filters.limit !== undefined) params.set("limit", String(filters.limit));
  if (filters.cursor) params.set("cursor", filters.cursor);
  const qs = params.toString();
  return qs ? `?${qs}` : "";
}

export const transactionsApi = {
  /** One page when `filters.limit` is set, otherwise every match — fetched page by page, since
   * the API never answers more than `TRANSACTION_UNPAGED_MAX` rows at once (security run-3). */
  list: async (
    filters?: transactions.TransactionFilters,
  ): Promise<transactions.TransactionPage> => {
    if (filters?.limit !== undefined) {
      return apiFetch<transactions.TransactionPage>(`/transactions${toQuery(filters)}`);
    }
    const first = await apiFetch<transactions.TransactionPage>(`/transactions${toQuery(filters)}`);
    if (!first.nextCursor) return first;
    const items = [...first.items];
    let cursor: string | null = first.nextCursor;
    while (cursor) {
      const page: transactions.TransactionPage = await apiFetch<transactions.TransactionPage>(
        `/transactions${toQuery({ ...filters, cursor })}`,
      );
      items.push(...page.items);
      cursor = page.nextCursor;
    }
    return { items, nextCursor: null };
  },

  /** Totals/count/categories over the whole filtered set — see the contract. */
  summary: (filters?: transactions.TransactionFilters) =>
    apiFetch<transactions.TransactionSummary>(`/transactions/summary${toQuery(filters)}`),

  create: (body: transactions.CreateTransaction, idempotencyKey: string) =>
    apiFetch<transactions.Transaction>("/transactions", {
      method: "POST",
      body: JSON.stringify(body),
      idempotencyKey,
    }),

  update: (id: string, body: transactions.UpdateTransaction) =>
    apiFetch<transactions.Transaction>(`/transactions/${id}`, {
      method: "PATCH",
      body: JSON.stringify(body),
    }),

  remove: (id: string, body: transactions.RemoveTransaction = {}) =>
    apiFetch<void>(`/transactions/${id}`, { method: "DELETE", body: JSON.stringify(body) }),

  /** A transfer is created, read, edited and deleted as a PAIR (FR-015). */
  transfer: {
    get: (groupId: string) => apiFetch<transactions.Transfer>(`/transactions/transfers/${groupId}`),

    create: (body: transactions.CreateTransfer, idempotencyKey: string) =>
      apiFetch<transactions.Transfer>("/transactions/transfers", {
        method: "POST",
        body: JSON.stringify(body),
        idempotencyKey,
      }),

    update: (groupId: string, body: transactions.UpdateTransfer) =>
      apiFetch<transactions.Transfer>(`/transactions/transfers/${groupId}`, {
        method: "PATCH",
        body: JSON.stringify(body),
      }),

    remove: (groupId: string) =>
      apiFetch<void>(`/transactions/transfers/${groupId}`, { method: "DELETE" }),

    /** "Transferir pendientes" (specs/036). */
    cover: (body: transactions.CoverTransfer, idempotencyKey: string) =>
      apiFetch<transactions.CoverTransferResponse>("/transactions/transfers/cover", {
        method: "POST",
        body: JSON.stringify(body),
        idempotencyKey,
      }),
  },

  attachments: {
    list: (transactionId: string) =>
      apiFetch<transactions.Attachment[]>(`/transactions/${transactionId}/attachments`),

    upload: (transactionId: string, file: File) => {
      const form = new FormData();
      form.append("file", file);
      // No Content-Type header on purpose: the browser has to set the multipart
      // boundary itself.
      return apiFetch<transactions.Attachment>(`/transactions/${transactionId}/attachments`, {
        method: "POST",
        body: form,
      });
    },

    url: (transactionId: string, attachmentId: string) =>
      apiFetch<transactions.AttachmentUrl>(
        `/transactions/${transactionId}/attachments/${attachmentId}/url`,
      ),

    remove: (transactionId: string, attachmentId: string) =>
      apiFetch<void>(`/transactions/${transactionId}/attachments/${attachmentId}`, {
        method: "DELETE",
      }),
  },
};
