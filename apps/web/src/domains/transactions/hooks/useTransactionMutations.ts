import { useMutation, useQueryClient } from "@tanstack/react-query";

import type { transactions } from "@finance/contracts";

import { transactionsApi } from "../api/transactionsApi";

/** Transaction mutations; invalidate transactions + accounts (balances depend on them). */
export function useTransactionMutations() {
  const qc = useQueryClient();
  const invalidate = () => {
    void qc.invalidateQueries({ queryKey: ["transactions"] });
    void qc.invalidateQueries({ queryKey: ["accounts"] });
  };

  return {
    create: useMutation({
      mutationFn: (vars: { body: transactions.CreateTransaction; idempotencyKey: string }) =>
        transactionsApi.create(vars.body, vars.idempotencyKey),
      onSuccess: invalidate,
    }),
    update: useMutation({
      mutationFn: (vars: { id: string; body: transactions.UpdateTransaction }) =>
        transactionsApi.update(vars.id, vars.body),
      onSuccess: invalidate,
    }),
    // Deleting a statement's payment undoes it, which also unpays the instalments it settled.
    remove: useMutation({
      mutationFn: (vars: { id: string; statementAnswers?: transactions.StatementAnswers }) =>
        transactionsApi.remove(vars.id, { statementAnswers: vars.statementAnswers }),
      onSuccess: () => {
        invalidate();
        void qc.invalidateQueries({ queryKey: ["installments"] });
      },
    }),
  };
}
