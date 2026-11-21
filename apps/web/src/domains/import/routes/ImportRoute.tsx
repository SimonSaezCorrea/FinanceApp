import { ChevronRight, Download, FileSpreadsheet, Upload } from "lucide-react";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import type { accounts } from "@finance/contracts";

import { toast } from "sonner";

import { cn } from "@finance/ui/src/shared/lib/cn";
import { Button } from "@finance/ui/src/shared/ui/button";
import { PageHeader } from "../../../shared/ui/page-header";
import { Skeleton, SkeletonScreen } from "../../../shared/ui/skeleton";
import { EmptyState, ErrorState } from "../../../shared/ui/states";
import { accountMetaLine } from "../../accounts/lib/accountMeta";
import { ACCOUNT_ICON, isCreditType } from "../../accounts/components/accountVisuals";
import { useAccounts } from "../../accounts/hooks/useAccounts";
import { useAllowedCurrencies } from "../../reference/hooks/useAllowedCurrencies";
import { useCategories, useInstitutions } from "../../reference/hooks/useReference";
import { AccountImportPanel, type AccountImportAction } from "../components/AccountImportPanel";
import { DownloadTemplateDialog, type TemplateContent } from "../components/DownloadTemplateDialog";
import { ImportMovementsPanel } from "../components/ImportMovementsPanel";
import { TemplateImportPanel } from "../components/TemplateImportPanel";
import { buildTemplate, type TemplateRefs } from "../lib/buildTemplate";
import { loadExistingData, templateRefs } from "../lib/loadExistingData";
import { useCustomFields } from "../../custom-fields/hooks/useCustomFields";
import { scopeExistingData, scopeExistingRows } from "../lib/accountScope";
import { existingRows } from "../lib/templateData";
import { withBrand } from "@finance/ui/src/shared/lib/brand";
import { saveFile } from "../../../shared/lib/saveFile";

/**
 * The "Importar" section: a spreadsheet is always imported into ONE account, so
 * the page first asks which one, then opens the import panel for it. Only active
 * accounts are offered — an inactive one takes no new movements.
 *
 * Above it, the fik template (specs/027): download a spreadsheet built with the
 * user's own accounts, cards and categories, fill it, upload it — for bringing a
 * whole personal spreadsheet (debts, instalments, goals…) in one go.
 */
export function ImportRoute() {
  const { t, i18n } = useTranslation();
  const query = useAccounts({ status: "active" });
  const [target, setTarget] = useState<accounts.BankAccount | null>(null);
  // Kept after closing so the panels' exit animation still has an account to render.
  const [choiceOpen, setChoiceOpen] = useState(false);
  const [open, setOpen] = useState(false);
  /** The account the template download/upload is for; null = the whole template above the list. */
  const [templateAccount, setTemplateAccount] = useState<accounts.BankAccount | null>(null);

  const list = useMemo(
    () => (query.isError ? [] : (query.data ?? [])),
    [query.isError, query.data],
  );
  const typeLabel = (type: accounts.AccountType) => t(`accounts.type.${type}`);

  const categories = useCategories();
  const institutions = useInstitutions("CL");
  const allowedCurrencies = useAllowedCurrencies();
  // The person's custom fields (specs/036): one extra template column each.
  const customFieldList = useCustomFields();
  const [templateOpen, setTemplateOpen] = useState(false);
  const [downloadOpen, setDownloadOpen] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const refs = useMemo<TemplateRefs>(
    () =>
      templateRefs({
        accounts: list,
        categories: categories.data ?? [],
        currencies: allowedCurrencies.map((c) => c.code),
        institutions: (institutions.data ?? []).map((i) => ({ id: i.id, name: i.name })),
        customFields: customFieldList.data ?? [],
      }),
    [list, categories.data, allowedCurrencies, institutions.data, customFieldList.data],
  );

  /** Everything the user has — or only what one account is involved in — fetched only when a
   * pre-filled template is asked for. */
  async function loadExisting(account: accounts.BankAccount | null) {
    const data = await loadExistingData(categories.data ?? []);
    if (!account) return existingRows(data, t, refs.customFields);
    const rows = existingRows(scopeExistingData(data, account.id), t, refs.customFields);
    return scopeExistingRows(rows, account);
  }

  async function download(content: TemplateContent) {
    setDownloading(true);
    try {
      const existing = content === "prefilled" ? await loadExisting(templateAccount) : undefined;
      const blob = await buildTemplate({
        refs,
        t,
        locale: i18n.language,
        existing,
        // Only a file holding one account's DATA needs the mark that keeps it from replacing all.
        scopeAccountId: templateAccount && existing ? templateAccount.id : undefined,
      });
      const name = templateAccount
        ? `${t("import.template.cardTitle")} - ${templateAccount.name}`
        : t("import.template.cardTitle");
      saveFile(blob, `${name}.xlsx`);
      setDownloadOpen(false);
    } catch {
      toast.error(t("import.template.downloadError"));
    } finally {
      setDownloading(false);
    }
  }

  function pick(account: accounts.BankAccount) {
    setTarget(account);
    setChoiceOpen(true);
  }

  /** One of the account panel's choices: each opens its own panel for that account. */
  function act(action: AccountImportAction) {
    if (!target) return;
    setChoiceOpen(false);
    if (action === "statement") {
      setOpen(true);
      return;
    }
    setTemplateAccount(target);
    if (action === "download") setDownloadOpen(true);
    else setTemplateOpen(true);
  }

  /** The whole template above the list: no account. */
  function openWhole(which: "download" | "upload") {
    setTemplateAccount(null);
    if (which === "download") setDownloadOpen(true);
    else setTemplateOpen(true);
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        help="import"
        title={t("import.title")}
        description={t("import.pageDescription")}
      />

      <section className="flex flex-col gap-4 rounded-xl border bg-card p-5 shadow-sm sm:flex-row sm:items-center">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-chip text-muted-foreground">
          <FileSpreadsheet className="h-5 w-5" aria-hidden />
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <h2 className="text-sm font-medium">{withBrand(t("import.template.cardTitle"))}</h2>
          <p className="text-sm text-muted-foreground">{t("import.template.cardDescription")}</p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={!query.data || !categories.data}
            onClick={() => openWhole("download")}
          >
            <Download className="h-4 w-4" aria-hidden />
            {t("import.template.download")}
          </Button>
          <Button
            variant="accent"
            size="sm"
            disabled={!query.data}
            onClick={() => openWhole("upload")}
          >
            <Upload className="h-4 w-4" aria-hidden />
            {t("import.template.upload")}
          </Button>
        </div>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-sm font-medium text-muted-foreground">{t("import.pickAccount")}</h2>
        {query.isLoading ? (
          <AccountGridSkeleton label={t("app.loading")} />
        ) : query.isError ? (
          <ErrorState inline error={query.error} onRetry={() => void query.refetch()} />
        ) : list.length === 0 ? (
          <EmptyState title={t("accounts.empty")} />
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {list.map((account) => {
              const Icon = ACCOUNT_ICON[account.type];
              const isCredit = isCreditType(account.type);
              return (
                <li key={account.id}>
                  <button
                    type="button"
                    onClick={() => pick(account)}
                    className={cn(
                      "group flex w-full items-center gap-3 rounded-xl border bg-card p-4 text-left shadow-sm transition-colors",
                      isCredit ? "hover:border-accent/60" : "hover:border-primary/40",
                    )}
                  >
                    <span
                      className={cn(
                        "flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[9px] bg-chip",
                        isCredit ? "text-accent" : "text-muted-foreground",
                      )}
                    >
                      <Icon className="h-[17px] w-[17px]" aria-hidden />
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate text-sm font-medium">{account.name}</span>
                      <span className="truncate text-xs text-muted-foreground">
                        {accountMetaLine(account, typeLabel)}
                      </span>
                    </span>
                    <ChevronRight
                      className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5"
                      aria-hidden
                    />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <DownloadTemplateDialog
        open={downloadOpen}
        onOpenChange={setDownloadOpen}
        downloading={downloading}
        onDownload={(content) => void download(content)}
        accountName={templateAccount?.name}
      />
      <TemplateImportPanel open={templateOpen} onOpenChange={setTemplateOpen} refs={refs} />

      {target ? (
        <>
          <AccountImportPanel
            account={target}
            open={choiceOpen}
            onOpenChange={setChoiceOpen}
            onPick={act}
          />
          <ImportMovementsPanel
            key={target.id}
            open={open}
            onOpenChange={setOpen}
            account={target}
          />
        </>
      ) : null}
    </div>
  );
}

/** Loading shape of the account picker: the same grid and row height as the real buttons, so
 * the list lands without moving anything (icon tile, name, meta line, chevron). */
function AccountGridSkeleton({ label }: Readonly<{ label: string }>) {
  return (
    <SkeletonScreen label={label}>
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {["w-32", "w-40", "w-28", "w-36", "w-24", "w-44"].map((w) => (
          <li
            key={w}
            className="flex items-center gap-3 rounded-xl border bg-card p-4 shadow-sm"
            aria-hidden
          >
            <Skeleton className="h-[34px] w-[34px] shrink-0 rounded-[9px]" />
            <span className="flex min-w-0 flex-1 flex-col gap-1.5">
              <Skeleton className={cn("h-3.5", w)} />
              <Skeleton className="h-3 w-3/4" />
            </span>
            <Skeleton className="h-4 w-4 shrink-0 rounded-sm" />
          </li>
        ))}
      </ul>
    </SkeletonScreen>
  );
}
