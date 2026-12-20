import { TrendingDown, TrendingUp } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";

import type { accounts } from "@finance/contracts";
import { formatMoney } from "@finance/money";
import { cn } from "@finance/ui/src/shared/lib/cn";
import { buttonClasses } from "@finance/ui/src/shared/ui/button-classes";

import { MaskedAmount } from "../../profile/components/MaskedAmount";
import { useTransactions } from "../../transactions/hooks/useTransactions";
import { Sparkline } from "../../../shared/ui/sparkline";
import { accountMetaLine } from "../lib/accountMeta";
import { AccountVisualCard } from "./AccountVisualCard";
import { ACCOUNT_ICON, isCreditType } from "./accountVisuals";

/**
 * The right-hand pane of Cuentas (wide layout): the chosen account as the app draws it everywhere
 * else (its cards, with last digits, expiry and credit pool), its balance over the last 30 days
 * and its latest movements. "Abrir cuenta" goes to the full detail.
 */
export function AccountPane({
  account,
  holder,
  compact = false,
}: Readonly<{
  account: accounts.BankAccount;
  holder?: string;
  /** Tablet: no balance chart and fewer movements. */
  compact?: boolean;
}>) {
  const { t, i18n } = useTranslation();
  const Icon = ACCOUNT_ICON[account.type];
  const isCredit = isCreditType(account.type);
  const money = (value: string) =>
    formatMoney(value, { locale: i18n.language, currency: account.currency });
  const pct = account.balanceChangePct === null ? null : Number(account.balanceChangePct);
  const recent = useTransactions({ bankAccountId: account.id, limit: compact ? 3 : 5 });
  // Only the cards in use, the primary first; the inactive ones live in the account's detail.
  const cards = account.cards
    .filter((card) => card.isActive)
    .sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary));

  return (
    <section className="flex min-w-0 flex-col gap-5 rounded-2xl border bg-card p-6 shadow-sm">
      <header className="flex flex-wrap items-start gap-4">
        <span
          className={cn(
            "flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-chip",
            isCredit ? "text-accent" : "text-primary",
          )}
        >
          <Icon className="h-6 w-6" aria-hidden />
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <h2 className="truncate text-xl font-semibold tracking-tight">{account.name}</h2>
          <p className="truncate text-sm text-muted-foreground">
            {accountMetaLine(account, (type) => t(`accounts.type.${type}`))}
          </p>
        </div>
        <div className="flex shrink-0 gap-2">
          <Link to="/import" className={buttonClasses({ variant: "outline", size: "sm" })}>
            {t("accounts.pane.import")}
          </Link>
          <Link to={`/accounts/${account.id}`} className={buttonClasses({ size: "sm" })}>
            {t("accounts.pane.open")}
          </Link>
        </div>
      </header>

      <div
        className={cn(
          "grid gap-4",
          cards.length > 1 ? "grid-cols-[repeat(auto-fill,minmax(17rem,1fr))]" : "max-w-md",
        )}
        aria-label={t("accounts.pane.cards")}
      >
        {cards.length === 0 ? (
          <AccountVisualCard account={account} accountOnly holder={holder} />
        ) : (
          cards.map((card) => (
            <AccountVisualCard key={card.id} account={account} card={card} holder={holder} />
          ))
        )}
      </div>

      {isCredit ? null : (
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-col gap-1">
            <span className="text-3xl font-semibold tabular-nums tracking-tight">
              <MaskedAmount>{money(account.currentBalance)}</MaskedAmount>
            </span>
            {pct !== null ? (
              <span
                className={cn(
                  "flex items-center gap-1.5 text-sm",
                  pct < 0 ? "text-destructive" : "text-success",
                )}
              >
                {pct < 0 ? (
                  <TrendingDown className="h-3.5 w-3.5" aria-hidden />
                ) : (
                  <TrendingUp className="h-3.5 w-3.5" aria-hidden />
                )}
                {t("accounts.card.trend", {
                  pct: `${pct > 0 ? "+" : ""}${pct.toLocaleString(i18n.language, { maximumFractionDigits: 1 })}`,
                })}
              </span>
            ) : null}
          </div>
          {compact ? null : (
            <div className="flex flex-col items-end gap-1">
              <Sparkline
                data={account.balanceSeries}
                width={220}
                height={48}
                tone={pct !== null && pct < 0 ? "danger" : "success"}
              />
              <span className="text-xs text-dim">{t("accounts.pane.series")}</span>
            </div>
          )}
        </div>
      )}

      <div className="flex flex-col">
        <div className="flex items-center justify-between pb-1">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {t("accounts.pane.recent")}
          </h3>
          <Link
            to={`/accounts/${account.id}`}
            className="text-xs text-primary underline-offset-4 hover:underline"
          >
            {t("accounts.pane.all")}
          </Link>
        </div>
        {recent.isPending ? (
          <p className="py-3 text-sm text-muted-foreground" aria-busy="true">
            {t("app.loading")}
          </p>
        ) : (recent.data ?? []).length === 0 ? (
          <p className="py-3 text-sm text-muted-foreground">{t("accounts.pane.none")}</p>
        ) : (
          <ul className="divide-y">
            {(recent.data ?? []).map((tx) => (
              <li key={tx.id} className="flex min-h-12 items-center gap-3 py-2">
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-sm font-medium">{tx.description ?? "-"}</span>
                  <span className="text-xs text-muted-foreground">
                    {new Date(tx.occurredAt).toLocaleDateString(i18n.language, {
                      day: "numeric",
                      month: "short",
                    })}
                  </span>
                </span>
                <span
                  className={cn(
                    "whitespace-nowrap text-sm font-semibold tabular-nums",
                    tx.type === "INCOME" && "text-success",
                  )}
                >
                  <MaskedAmount>
                    {tx.type === "INCOME" ? "+" : "−"}
                    {money(tx.amount)}
                  </MaskedAmount>
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
