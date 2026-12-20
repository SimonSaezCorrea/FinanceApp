import { useTranslation } from "react-i18next";

import type { accounts } from "@finance/contracts";

import { ResponsiveSurface } from "@finance/ui/src/shared/ui/overlay";

import { type AccountImportAction, ImportActions } from "./ImportActions";

export type { AccountImportAction };

/**
 * What tapping an account (or "Todas las cuentas") opens where the two panes don't fit: the same
 * ways in as the wide layout's right pane, in a window on a phone and a modal beyond it.
 */
export function AccountImportPanel({
  account,
  open,
  onOpenChange,
  onPick,
  disabled,
}: Readonly<{
  /** null = the whole mifik spreadsheet. */
  account: accounts.BankAccount | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onPick: (action: AccountImportAction) => void;
  disabled?: Partial<Record<AccountImportAction, boolean>>;
}>) {
  const { t } = useTranslation();

  return (
    <ResponsiveSurface
      open={open}
      onOpenChange={onOpenChange}
      className="max-w-md"
      title={account ? account.name : t("import.pane.wholeTitle")}
      description={
        account ? t("import.accountPanel.description") : t("import.pane.wholeDescription")
      }
    >
      <ImportActions account={account} onPick={onPick} disabled={disabled} />
    </ResponsiveSurface>
  );
}
