import type { accounts } from "@finance/contracts";

import { apiFetch } from "@finance/client";

function toQuery(filters?: accounts.AccountFilters): string {
  if (!filters?.status) return "";
  return `?status=${filters.status}`;
}

export const accountsApi = {
  list: (filters?: accounts.AccountFilters) =>
    apiFetch<accounts.BankAccount[]>(`/accounts${toQuery(filters)}`),

  get: (id: string) => apiFetch<accounts.BankAccount>(`/accounts/${id}`),

  create: (body: accounts.CreateBankAccount) =>
    apiFetch<accounts.BankAccount>("/accounts", { method: "POST", body: JSON.stringify(body) }),

  update: (id: string, body: accounts.UpdateBankAccount) =>
    apiFetch<accounts.BankAccount>(`/accounts/${id}`, {
      method: "PATCH",
      body: JSON.stringify(body),
    }),

  setStatus: (id: string, status: accounts.AccountStatus) =>
    apiFetch<accounts.BankAccount>(`/accounts/${id}/status`, {
      method: "POST",
      body: JSON.stringify({ status }),
    }),

  creditStatements: (id: string) =>
    apiFetch<accounts.CreditStatement[]>(`/accounts/${id}/credit-statements`),

  generateStatements: (id: string, body: accounts.GenerateStatement) =>
    apiFetch<accounts.CreditStatement[]>(`/accounts/${id}/generate-statements`, {
      method: "POST",
      body: JSON.stringify(body),
    }),

  updateStatementDates: (id: string, statementId: string, body: accounts.UpdateStatementDates) =>
    apiFetch<accounts.CreditStatement[]>(`/accounts/${id}/credit-statements/${statementId}/dates`, {
      method: "PATCH",
      body: JSON.stringify(body),
    }),

  setAutoPay: (id: string, body: accounts.SetAutoPay) =>
    apiFetch<accounts.CreditStatement[]>(`/accounts/${id}/autopay`, {
      method: "PUT",
      body: JSON.stringify(body),
    }),

  setStatementAutoPay: (id: string, statementId: string, body: accounts.SetStatementAutoPay) =>
    apiFetch<accounts.CreditStatement[]>(
      `/accounts/${id}/credit-statements/${statementId}/autopay`,
      { method: "PUT", body: JSON.stringify(body) },
    ),

  payCreditStatement: (
    id: string,
    statementId: string,
    body: accounts.PayCreditStatement,
    idempotencyKey: string,
  ) =>
    apiFetch<accounts.CreditStatement>(`/accounts/${id}/credit-statements/${statementId}/pay`, {
      method: "POST",
      body: JSON.stringify(body),
      idempotencyKey,
    }),

  /** Spec 019: abona against the account's CURRENTLY OPEN period, without
   * closing it — never "pay everything" (the period is still accumulating). */
  prepayCreditStatement: (
    id: string,
    statementId: string,
    body: accounts.PrepayCreditStatement,
    idempotencyKey: string,
  ) =>
    apiFetch<accounts.CreditStatement>(`/accounts/${id}/credit-statements/${statementId}/prepay`, {
      method: "POST",
      body: JSON.stringify(body),
      idempotencyKey,
    }),

  /** Spec 028 US3: the bank converted an overdue period in another currency into a charge on
   * the account's own currency — `body.amount` is that charge. */
  transferCreditStatement: (
    id: string,
    statementId: string,
    body: accounts.TransferStatement,
    idempotencyKey: string,
  ) =>
    apiFetch<accounts.CreditStatement>(
      `/accounts/${id}/credit-statements/${statementId}/transfer`,
      {
        method: "POST",
        body: JSON.stringify(body),
        idempotencyKey,
      },
    ),

  /** "Deshacer pago": undoes a statement's payment (back to PENDING). */
  undoCreditStatementPayment: (id: string, statementId: string, idempotencyKey: string) =>
    apiFetch<accounts.CreditStatement>(`/accounts/${id}/credit-statements/${statementId}/payment`, {
      method: "DELETE",
      idempotencyKey,
    }),

  /** Undoes a transfer while the period that received the charge isn't settled. */
  undoTransferCreditStatement: (id: string, statementId: string, idempotencyKey: string) =>
    apiFetch<accounts.CreditStatement>(
      `/accounts/${id}/credit-statements/${statementId}/transfer`,
      {
        method: "DELETE",
        idempotencyKey,
      },
    ),

  /** Correct what was PAID on a settled period (its total is only ever synced). */
  updateStatementPayment: (
    id: string,
    statementId: string,
    amount: string,
    chargedAmount?: string,
  ) =>
    apiFetch<accounts.CreditStatement>(`/accounts/${id}/credit-statements/${statementId}/payment`, {
      method: "PATCH",
      body: JSON.stringify({ amount, chargedAmount } satisfies accounts.UpdateStatementPayment),
    }),

  /** Reconcile a period against the movements dated inside it. */
  syncCreditStatement: (id: string, statementId: string) =>
    apiFetch<accounts.CreditStatement>(`/accounts/${id}/credit-statements/${statementId}/sync`, {
      method: "POST",
    }),

  /** What deleting the account could take with it, counted before confirming. */
  deletionImpact: (id: string) =>
    apiFetch<accounts.AccountDeletionImpact>(`/accounts/${id}/deletion-impact`),

  /** Delete the account and, as chosen, what hangs off it. */
  remove: (id: string, options?: accounts.RemoveAccount) =>
    apiFetch<void>(`/accounts/${id}`, {
      method: "DELETE",
      ...(options ? { body: JSON.stringify(options satisfies accounts.RemoveAccount) } : {}),
    }),
};
