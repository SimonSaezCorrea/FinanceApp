import { Scale } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import type { accounts } from "@finance/contracts";
import { currencyScale, formatMoney, subtractMoney, toMoney } from "@finance/money";
import { Button } from "@finance/ui/src/shared/ui/button";
import { Input } from "@finance/ui/src/shared/ui/input";

import {
  formatTypedAmount,
  groupingLocaleFor,
  parseTypedAmount,
} from "../../../shared/lib/amountInput";
import { localDay } from "../../exchange-rates/lib/day";
import { TransactionCreateModal } from "../../transactions/components/TransactionCreateModal";

/**
 * "Cuadrar con el banco" (spec 045): the person types what the bank charged and sees how far the
 * movements are from it, above the very list to compare. The figure is never saved and changes
 * nothing; what closes the gap is writing down the missing movements, which join this statement
 * without being asked about it.
 */
export function StatementReconcile({
  account,
  statement,
}: Readonly<{ account: accounts.BankAccount; statement: accounts.CreditStatement }>) {
  const { t, i18n } = useTranslation();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [adding, setAdding] = useState(false);
  if (statement.closedAt === null) return null;

  if (!open) {
    return (
      <Button variant="outline" size="sm" className="self-start" onClick={() => setOpen(true)}>
        <Scale className="h-4 w-4" aria-hidden />
        {t("accounts.reconcile.title")}
      </Button>
    );
  }

  const { currency } = statement;
  const locale = groupingLocaleFor(currency, i18n.language);
  const money = (v: string) => formatMoney(v, { locale: i18n.language, currency });
  const bank = typed.replace(/\.$/, "");
  const difference = bank === "" ? null : toMoney(subtractMoney(bank, statement.amount));

  return (
    <section
      aria-label={t("accounts.reconcile.title")}
      className="flex flex-col gap-3 rounded-xl border bg-muted/40 p-4"
    >
      <label className="flex flex-col gap-1.5 text-sm">
        <span className="font-medium">{t("accounts.reconcile.label")}</span>
        <Input
          inputMode="decimal"
          value={formatTypedAmount(typed, locale)}
          onChange={(e) =>
            setTyped(parseTypedAmount(e.target.value, locale, currencyScale(currency)))
          }
          placeholder={money(statement.amount)}
          autoFocus
        />
      </label>
      <p className="text-sm text-muted-foreground" aria-live="polite">
        {difference === null
          ? t("accounts.reconcile.hint")
          : difference.isZero()
            ? t("accounts.reconcile.even")
            : difference.isPositive()
              ? t("accounts.reconcile.missing", { amount: money(difference.toString()) })
              : t("accounts.reconcile.extra", { amount: money(difference.abs().toString()) })}
      </p>
      <div className="flex flex-wrap gap-2">
        {difference?.greaterThan(0) ? (
          <Button size="sm" onClick={() => setAdding(true)}>
            {t("accounts.reconcile.add")}
          </Button>
        ) : null}
        <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>
          {t("app.close")}
        </Button>
      </div>
      <TransactionCreateModal
        open={adding}
        onOpenChange={setAdding}
        defaultBankAccountId={account.id}
        lockAccount
        nested
        forStatement={{
          id: statement.id,
          currency,
          from: localDay(new Date(statement.periodStart)),
          to: localDay(new Date(statement.closedAt)),
        }}
      />
    </section>
  );
}
