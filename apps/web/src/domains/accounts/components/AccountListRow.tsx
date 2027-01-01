import { useTranslation } from "react-i18next";

import type { accounts } from "@finance/contracts";
import { formatMoney } from "@finance/money";
import { cn } from "@finance/ui/src/shared/lib/cn";

import { ApproxAmount } from "../../exchange-rates/components/ApproxAmount";
import { MaskedAmount } from "../../profile/components/MaskedAmount";
import { accountMetaLine } from "../lib/accountMeta";
import { accountNet, owedLabel } from "../lib/grouping";
import { ACCOUNT_ICON, isCreditType } from "./accountVisuals";

/** One account in the wide layout's list: choosing it shows its pane beside the list. */
export function AccountListRow({
  account,
  selected,
  onSelect,
  compact = false,
}: Readonly<{
  account: accounts.BankAccount;
  selected: boolean;
  onSelect: () => void;
  /** Tablet: name and balance only. */
  compact?: boolean;
}>) {
  const { t, i18n } = useTranslation();
  const Icon = ACCOUNT_ICON[account.type];
  const isCredit = isCreditType(account.type);
  const money = (value: string) =>
    formatMoney(value, { locale: i18n.language, currency: account.currency });
  const zero = !isCredit && Number(account.currentBalance) === 0;

  return (
    <button
      type="button"
      onClick={onSelect}
      aria-current={selected ? "true" : undefined}
      className={cn(
        "flex w-full items-center gap-3 rounded-xl p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        selected ? "bg-primary/10 shadow-[inset_3px_0_0_hsl(var(--primary))]" : "hover:bg-muted/60",
      )}
    >
      <span
        className={cn(
          "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-chip",
          isCredit ? "text-accent" : selected ? "text-primary" : "text-muted-foreground",
        )}
      >
        <Icon className="h-5 w-5" aria-hidden />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-sm font-semibold">{account.name}</span>
        {compact ? null : (
          <span className="truncate text-xs text-muted-foreground">
            {accountMetaLine(account, (type) => t(`accounts.type.${type}`))}
          </span>
        )}
      </span>
      <span className="flex flex-col items-end gap-0.5">
        <span
          className={cn(
            "whitespace-nowrap text-sm font-semibold tabular-nums",
            isCredit && "text-accent",
            zero && "text-muted-foreground",
          )}
        >
          <MaskedAmount>
            {isCredit ? owedLabel(account.creditUsed, money) : money(account.currentBalance)}
          </MaskedAmount>
        </span>
        {account.status === "INACTIVE" ? (
          <span className="rounded-full bg-chip px-2 py-0.5 text-xs text-muted-foreground">
            {t("accounts.status.INACTIVE")}
          </span>
        ) : compact ? null : (
          <ApproxAmount
            amount={isCredit ? accountNet(account) : account.currentBalance}
            currency={account.currency}
            className="text-xs tabular-nums text-dim"
          />
        )}
      </span>
    </button>
  );
}
