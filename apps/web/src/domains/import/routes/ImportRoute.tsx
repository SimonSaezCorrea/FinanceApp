import { FileSpreadsheet } from "lucide-react";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import type { accounts } from "@finance/contracts";

import { toast } from "sonner";

import { cn } from "@finance/ui/src/shared/lib/cn";
import {
  IMPORT_PANES_MIN_WIDTH,
  PANES_ROOMY_MIN_WIDTH,
  useElementWidth,
} from "../../../shared/lib/useElementWidth";
import { PageHeader } from "../../../shared/ui/page-header";
import { Skeleton, SkeletonScreen } from "../../../shared/ui/skeleton";
import { EmptyState, ErrorState } from "../../../shared/ui/states";
import { accountMetaLine } from "../../accounts/lib/accountMeta";
import { ACCOUNT_ICON, isCreditType } from "../../accounts/components/accountVisuals";
import { useAccounts } from "../../accounts/hooks/useAccounts";
import { useAllowedCurrencies } from "../../reference/hooks/useAllowedCurrencies";
import { useCategories, useInstitutions } from "../../reference/hooks/useReference";
import { AccountImportPanel, type AccountImportAction } from "../components/AccountImportPanel";
import { ImportPane } from "../components/ImportPane";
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
  const [measure, width] = useElementWidth();
  const wide = width !== null && width >= IMPORT_PANES_MIN_WIDTH;
  const [target, setTarget] = useState<accounts.BankAccount | null>(null);
  /** The row chosen in the list: an account id, or "all" for the whole spreadsheet. */
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // Narrow layouts: the choices open in a surface. Kept after closing for its exit animation.
  const [choiceAccount, setChoiceAccount] = useState<accounts.BankAccount | null>(null);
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

  const effectiveId = selectedId ?? list[0]?.id ?? "all";
  const selected = list.find((a) => a.id === effectiveId) ?? null;
  const ready = {
    download: !query.data || !categories.data,
    upload: !query.data,
  };

  /** A row of the list: the wide layout shows its actions beside it, the narrow one in a surface. */
  function pick(id: string) {
    setSelectedId(id);
    if (wide) return;
    setChoiceAccount(list.find((a) => a.id === id) ?? null);
    setChoiceOpen(true);
  }

  /** One of the choices, for an account or (null) the whole spreadsheet. */
  function act(action: AccountImportAction, account: accounts.BankAccount | null) {
    setChoiceOpen(false);
    if (action === "statement" && account) {
      setTarget(account);
      setOpen(true);
      return;
    }
    setTemplateAccount(account);
    if (action === "download") setDownloadOpen(true);
    else setTemplateOpen(true);
  }

  const row = (id: string, inner: React.ReactNode, dashed = false) => (
    <li key={id}>
      <button
        type="button"
        onClick={() => pick(id)}
        aria-current={wide && effectiveId === id ? "true" : undefined}
        className={cn(
          "flex w-full items-center gap-3 rounded-xl p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          dashed && "border border-dashed",
          wide && effectiveId === id
            ? "bg-primary/10 shadow-[inset_3px_0_0_hsl(var(--primary))]"
            : "hover:bg-muted/60",
        )}
      >
        {inner}
      </button>
    </li>
  );

  return (
    <div ref={measure} className="flex flex-col gap-6">
      <PageHeader
        help="import"
        title={t("import.title")}
        description={t("import.pageDescription")}
      />

      <div
        className={cn(
          "grid gap-6",
          wide &&
            (width >= PANES_ROOMY_MIN_WIDTH
              ? "grid-cols-[22rem_minmax(0,1fr)] items-start"
              : "grid-cols-[17rem_minmax(0,1fr)] items-start gap-5"),
        )}
      >
        <div className="flex flex-col gap-2">
          <ul className="flex flex-col">
            {row(
              "all",
              <>
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-chip text-primary">
                  <FileSpreadsheet className="h-5 w-5" aria-hidden />
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-sm font-semibold">
                    {t("import.pane.wholeTitle")}
                  </span>
                  <span className="truncate text-xs text-muted-foreground">
                    {withBrand(t("import.pane.wholeHint"))}
                  </span>
                </span>
              </>,
              true,
            )}
          </ul>
          <h2 className="px-3 pt-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {t("import.yourAccounts")}
          </h2>
          {query.isLoading ? (
            <AccountGridSkeleton label={t("app.loading")} />
          ) : query.isError ? (
            <ErrorState inline error={query.error} onRetry={() => void query.refetch()} />
          ) : list.length === 0 ? (
            <EmptyState title={t("accounts.empty")} />
          ) : (
            <ul className="flex flex-col">
              {list.map((account) => {
                const Icon = ACCOUNT_ICON[account.type];
                const isCredit = isCreditType(account.type);
                return row(
                  account.id,
                  <>
                    <span
                      className={cn(
                        "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-chip",
                        isCredit ? "text-accent" : "text-muted-foreground",
                      )}
                    >
                      <Icon className="h-5 w-5" aria-hidden />
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate text-sm font-semibold">{account.name}</span>
                      <span className="truncate text-xs text-muted-foreground">
                        {accountMetaLine(account, typeLabel)}
                      </span>
                    </span>
                  </>,
                );
              })}
            </ul>
          )}
        </div>

        {wide ? (
          <ImportPane
            key={effectiveId}
            account={selected}
            onPick={(action) => act(action, selected)}
            disabled={{ download: ready.download, upload: ready.upload }}
          />
        ) : null}
      </div>

      <DownloadTemplateDialog
        open={downloadOpen}
        onOpenChange={setDownloadOpen}
        downloading={downloading}
        onDownload={(content) => void download(content)}
        accountName={templateAccount?.name}
      />
      <TemplateImportPanel open={templateOpen} onOpenChange={setTemplateOpen} refs={refs} />

      <AccountImportPanel
        account={choiceAccount}
        open={choiceOpen}
        onOpenChange={setChoiceOpen}
        onPick={(action) => act(action, choiceAccount)}
        disabled={{ download: ready.download, upload: ready.upload }}
      />
      {target ? (
        <ImportMovementsPanel key={target.id} open={open} onOpenChange={setOpen} account={target} />
      ) : null}
    </div>
  );
}

/** Loading shape of the account picker: the same grid and row height as the real buttons, so
 * the list lands without moving anything (icon tile, name, meta line, chevron). */
function AccountGridSkeleton({ label }: Readonly<{ label: string }>) {
  return (
    <SkeletonScreen label={label}>
      <ul className="flex flex-col">
        {["w-32", "w-40", "w-28", "w-36", "w-24", "w-44"].map((w) => (
          <li key={w} className="flex items-center gap-3 p-3" aria-hidden>
            <Skeleton className="h-10 w-10 shrink-0 rounded-xl" />
            <span className="flex min-w-0 flex-1 flex-col gap-1.5">
              <Skeleton className={cn("h-3.5", w)} />
              <Skeleton className="h-3 w-3/4" />
            </span>
          </li>
        ))}
      </ul>
    </SkeletonScreen>
  );
}
