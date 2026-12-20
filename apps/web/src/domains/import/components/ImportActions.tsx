import { ChevronRight, Download, FileSpreadsheet, type LucideIcon, Upload } from "lucide-react";
import { useTranslation } from "react-i18next";

import type { accounts } from "@finance/contracts";

import { withBrand } from "@finance/ui/src/shared/lib/brand";
import { cn } from "@finance/ui/src/shared/lib/cn";

export type AccountImportAction = "download" | "upload" | "statement";

const ACTIONS: { value: AccountImportAction; icon: LucideIcon; cta: string }[] = [
  { value: "statement", icon: FileSpreadsheet, cta: "choose" },
  { value: "download", icon: Download, cta: "get" },
  { value: "upload", icon: Upload, cta: "send" },
];

/**
 * The ways into Importar for ONE account (the bank's statement, its template down/up) or, with no
 * account, for the whole mifik spreadsheet (template only). One card per way, each a real button:
 * the statement leads because it is what people come for most.
 */
export function ImportActions({
  account,
  onPick,
  disabled = {},
}: Readonly<{
  account: accounts.BankAccount | null;
  onPick: (action: AccountImportAction) => void;
  disabled?: Partial<Record<AccountImportAction, boolean>>;
}>) {
  const { t } = useTranslation();
  const actions = account ? ACTIONS : ACTIONS.filter((a) => a.value !== "statement");

  return (
    <ul className="flex flex-col gap-3">
      {actions.map(({ value, icon: Icon, cta }) => {
        const star = value === "statement";
        return (
          <li key={value}>
            <button
              type="button"
              disabled={disabled[value]}
              onClick={() => onPick(value)}
              className={cn(
                "flex w-full items-center gap-4 rounded-xl border bg-card p-4 text-left transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-60",
                star && "border-accent/50",
              )}
            >
              <span
                className={cn(
                  "flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-chip",
                  star ? "text-accent" : "text-primary",
                )}
              >
                <Icon className="h-5 w-5" aria-hidden />
              </span>
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold">
                    {withBrand(t(`import.accountPanel.${value}.title`))}
                  </span>
                  {star ? (
                    <span className="rounded-full bg-accent/15 px-2 py-0.5 text-xs font-medium text-accent">
                      {t("import.pane.common")}
                    </span>
                  ) : null}
                </span>
                <span className="text-xs text-muted-foreground">
                  {withBrand(t(`import.accountPanel.${value}.hint`))}
                </span>
              </span>
              <span
                aria-hidden
                className={cn(
                  "hidden h-10 shrink-0 items-center rounded-md px-4 text-sm font-semibold sm:inline-flex",
                  star ? "bg-accent text-accent-foreground" : "border bg-background",
                )}
              >
                {t(`import.pane.${cta}`)}
              </span>
              <ChevronRight
                className="h-4 w-4 shrink-0 text-muted-foreground sm:hidden"
                aria-hidden
              />
            </button>
          </li>
        );
      })}
    </ul>
  );
}
