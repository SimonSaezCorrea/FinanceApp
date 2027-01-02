import { useTranslation } from "react-i18next";

import type { accounts } from "@finance/contracts";
import { cn } from "@finance/ui/src/shared/lib/cn";

import { localDay } from "../../exchange-rates/lib/day";
import { useAccounts } from "../hooks/useAccounts";

/** Whether one unpaid statement pays itself, when and from where — or why it didn't (spec 045).
 * Nothing at all when the card doesn't pay itself or there is nothing left to pay. */
export function AutoPayStatus({
  statement,
  className,
}: Readonly<{ statement: accounts.CreditStatement; className?: string }>) {
  const { t, i18n } = useTranslation();
  const { data: all } = useAccounts();
  const autoPay = statement.autoPay;
  if (!autoPay || !(Number(statement.remainingAmount) > 0)) return null;

  const failed = autoPay.error !== null && autoPay.status === "SCHEDULED";
  const account =
    all?.find((a) => a.id === autoPay.fromAccountId)?.name ??
    t("accounts.undoPayment.unknownAccount");
  const text = failed
    ? t("accounts.autoPay.failed", {
        reason: t(`errors.${autoPay.error}`, { defaultValue: t("errors.INTERNAL_ERROR") }),
      })
    : autoPay.status === "SCHEDULED" && autoPay.date < localDay()
      ? t("accounts.autoPay.status.LATE", { account })
      : t(`accounts.autoPay.status.${autoPay.status}`, {
          account,
          currency: statement.currency,
          date: new Date(`${autoPay.date}T00:00:00`).toLocaleDateString(i18n.language, {
            day: "numeric",
            month: "short",
          }),
        });
  const needsAction = failed || autoPay.status === "NO_SOURCE";
  return (
    <p
      className={cn(
        "text-xs",
        needsAction ? "text-destructive" : "text-muted-foreground",
        className,
      )}
    >
      {text}
    </p>
  );
}
