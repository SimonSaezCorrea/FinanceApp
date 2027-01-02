import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import { failureCode } from "@finance/client";
import type { accounts, transactions } from "@finance/contracts";
import { formatMoney } from "@finance/money";

import { StatementQuestionDialog } from "../../accounts/components/StatementQuestionDialog";
import { useStatementQuestion } from "../../accounts/hooks/useStatementQuestion";
import { useCategoryCatalog } from "../../reference/hooks/useCategoryCatalog";
import { cn } from "@finance/ui/src/shared/lib/cn";
import { ConfirmModal } from "@finance/ui/src/shared/ui/overlay";
import { useTransactionMutations } from "../hooks/useTransactionMutations";

/**
 * Confirm deleting a movement — showing WHICH movement.
 *
 * A bare "delete this movement?" asks the user to trust that the row they meant
 * is the row that will go, which in a list of near-identical amounts is exactly
 * the moment to be specific. It also states the consequence: deleting gives the
 * money back to the account's balance (and to the credit pool when the movement
 * used one), which is not obvious from a table of rows. One in a statement already
 * paid asks about that statement first (spec 045).
 */
export function TransactionDeleteConfirm({
  transaction,
  accounts: accountList,
  onOpenChange,
  onDeleted,
}: Readonly<{
  transaction: transactions.Transaction | null;
  /** For naming the account/card the movement belongs to. */
  accounts: accounts.BankAccount[];
  onOpenChange: (open: boolean) => void;
  onDeleted?: (transaction: transactions.Transaction) => void;
}>) {
  const { t, i18n } = useTranslation();
  const { nameOf: categoryName } = useCategoryCatalog();
  const { remove } = useTransactionMutations();
  const question = useStatementQuestion();

  function confirm(statementAnswers?: transactions.StatementAnswers) {
    if (!transaction) return;
    remove.mutate(
      { id: transaction.id, statementAnswers },
      {
        onSuccess: () => {
          toast.success(t("transactions.deleted"));
          onOpenChange(false);
          onDeleted?.(transaction);
        },
        onError: (error) => {
          if (question.ask(error, confirm)) return;
          toast.error(
            t(`errors.${failureCode(error)}`, { defaultValue: t("errors.INTERNAL_ERROR") }),
          );
        },
      },
    );
  }

  const account = transaction
    ? accountList.find((a) => a.id === transaction.bankAccountId)
    : undefined;
  const card = account?.cards.find((c) => c.id === transaction?.cardId);
  const isIncome = transaction?.type === "INCOME";

  return (
    <>
      <ConfirmModal
        open={transaction !== null && question.pending === null}
        onOpenChange={onOpenChange}
        title={t("transactions.deleteConfirm")}
        description={t(
          (transaction?.paidStatementId ?? null) !== null
            ? "transactions.deleteStatementPaymentDescription"
            : (transaction?.settlementPairId ?? null) !== null
              ? "transactions.deletePrepaymentDescription"
              : "transactions.deleteConfirmDescription",
        )}
        confirmLabel={t("common.delete")}
        loading={remove.isPending}
        onConfirm={() => confirm()}
      >
        {transaction ? (
          <div className="flex flex-col gap-2 rounded-lg border border-border bg-muted/40 p-3">
            <div className="flex items-baseline justify-between gap-3">
              <span className="min-w-0 truncate text-sm font-medium">
                {transaction.description ??
                  categoryName(transaction.categoryId) ??
                  t("transactions.uncategorized")}
              </span>
              <span
                className={cn(
                  "shrink-0 text-sm font-semibold tabular-nums",
                  isIncome ? "text-success" : "text-destructive",
                )}
              >
                {isIncome ? "+" : "−"}
                {formatMoney(transaction.amount, {
                  locale: i18n.language,
                  currency: transaction.currency,
                })}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
              <span>{new Date(transaction.occurredAt).toLocaleDateString(i18n.language)}</span>
              {account ? <span>· {account.name}</span> : null}
              {card ? <span>· •••• {card.last4}</span> : null}
            </div>
          </div>
        ) : null}
      </ConfirmModal>
      <StatementQuestionDialog question={question} onDismiss={() => onOpenChange(false)} />
    </>
  );
}
