import { useTranslation } from "react-i18next";

import type { accounts } from "@finance/contracts";

import { withBrand } from "@finance/ui/src/shared/lib/brand";

import { useTransactions, useTransactionsSummary } from "../../transactions/hooks/useTransactions";
import { ACCOUNT_ICON } from "../../accounts/components/accountVisuals";
import { accountMetaLine } from "../../accounts/lib/accountMeta";
import { type AccountImportAction, ImportActions } from "./ImportActions";

/**
 * The right-hand pane of Importar (wide layout): what you can do with the chosen account, or with
 * the whole mifik spreadsheet. It shows how fresh the account is (its last movement) so you know
 * whether there is anything to bring in.
 */
export function ImportPane({
  account,
  onPick,
  disabled,
}: Readonly<{
  /** null = "Todas las cuentas": the whole spreadsheet. */
  account: accounts.BankAccount | null;
  onPick: (action: AccountImportAction) => void;
  disabled?: Partial<Record<AccountImportAction, boolean>>;
}>) {
  const { t, i18n } = useTranslation();
  const id = account?.id;
  const last = useTransactions({ bankAccountId: id, limit: 1 }, { enabled: !!id });
  const summary = useTransactionsSummary({ bankAccountId: id }, { enabled: !!id });
  const lastAt = last.data?.[0]?.occurredAt;
  const date = lastAt
    ? new Date(lastAt).toLocaleDateString(i18n.language, { day: "numeric", month: "short" })
    : null;
  const Icon = account ? ACCOUNT_ICON[account.type] : null;
  const steps = t("import.pane.steps", { returnObjects: true }) as {
    title: string;
    hint: string;
  }[];

  return (
    <section className="flex min-w-0 flex-col gap-5 rounded-2xl border bg-card p-6 shadow-sm">
      <header className="flex items-start gap-4">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-chip text-primary">
          {Icon ? <Icon className="h-6 w-6" aria-hidden /> : null}
          {!Icon ? <span className="text-lg font-semibold">xlsx</span> : null}
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <h2 className="truncate text-xl font-semibold tracking-tight">
            {account ? account.name : t("import.pane.wholeTitle")}
          </h2>
          <p className="truncate text-sm text-muted-foreground">
            {account
              ? accountMetaLine(account, (type) => t(`accounts.type.${type}`))
              : withBrand(t("import.pane.wholeHint"))}
          </p>
        </div>
        {account && !last.isPending ? (
          <div className="flex shrink-0 flex-col items-end gap-0.5 text-right">
            <span className="whitespace-nowrap text-sm tabular-nums">
              {date ? t("import.pane.lastMovement", { date }) : t("import.pane.noMovements")}
            </span>
            {summary.data ? (
              <span className="whitespace-nowrap text-xs tabular-nums text-muted-foreground">
                {t("import.pane.movements", { count: summary.data.total })}
              </span>
            ) : null}
          </div>
        ) : null}
      </header>

      {account ? null : (
        <>
          <p className="text-sm leading-relaxed">
            {withBrand(t("import.template.cardDescription"))}
          </p>
          <ol className="flex flex-col divide-y">
            {steps.map((step, i) => (
              <li key={step.title} className="flex items-center gap-3 py-3">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-chip text-xs font-semibold tabular-nums text-muted-foreground">
                  {i + 1}
                </span>
                <span className="flex flex-col">
                  <span className="text-sm font-medium">{step.title}</span>
                  <span className="text-xs text-muted-foreground">{step.hint}</span>
                </span>
              </li>
            ))}
          </ol>
        </>
      )}

      <ImportActions account={account} onPick={onPick} disabled={disabled} />
    </section>
  );
}
