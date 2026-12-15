import { AlertTriangle, FileSpreadsheet, Upload } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import { imports } from "@finance/contracts";
import { formatMoney } from "@finance/money";

import { useIdempotencyKey } from "../../../shared/hooks/useIdempotencyKey";
import { ApiRequestError } from "@finance/client";
import { cn } from "@finance/ui/src/shared/lib/cn";
import { Button } from "@finance/ui/src/shared/ui/button";
import { Input } from "@finance/ui/src/shared/ui/input";
import { ResponsiveSurface } from "@finance/ui/src/shared/ui/overlay";
import { Segmented } from "../../../shared/ui/segmented";
import { useTemplateImport } from "../hooks/useTemplateImport";
import { useStepUp } from "../../profile/hooks/useStepUp";
import type { TemplateRefs } from "../lib/buildTemplate";
import {
  readTemplateFile,
  TemplateReadError,
  type TemplateReadFailure,
  type TemplateSheetsRead,
} from "../lib/readTemplate";
import { resolveTemplate, type LocalIssue } from "../lib/resolveTemplate";
import { categoriesApi } from "../../categories/api/categoriesApi";
import { columnKey, sheetNameKey } from "../lib/templateSpec";
import { fieldIdOf, isCustomColumn } from "../lib/templateCustomFields";
import { withBrand } from "@finance/ui/src/shared/lib/brand";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  refs: TemplateRefs;
}

/** A problem to show, whichever side found it. */
interface ShownIssue {
  sheet: imports.TemplateSheetKey;
  row: number;
  message: string;
}

/**
 * Uploads a filled fik template (specs/027). The file is read and resolved in
 * the browser; the API then validates it for real (`preview`, which writes
 * nothing) and shows what it would do — counts per sheet, the effect on each
 * account under a chosen balance mode — or every problem, on its sheet and row.
 * Importing is all-or-nothing and retry-safe.
 *
 * Template v2: the file can either ADD to what the app holds or REPLACE all of it
 * (accounts, cards and records are deleted and rebuilt from the file). Replacing
 * shows what it deletes and asks for the confirmation word before it's enabled.
 */
export function TemplateImportPanel({ open, onOpenChange, refs }: Readonly<Props>) {
  const { t, i18n } = useTranslation();
  const { preview, commit } = useTemplateImport();
  const idempotencyKey = useIdempotencyKey();
  // "Reemplazar todo" asks the server for a recent step-up (security run-3): confirm, then retry.
  const { needsStepUp, stepUpPanel } = useStepUp(t("import.template.ui.replaceStepUp"));
  const inputRef = useRef<HTMLInputElement>(null);
  const labelers = useMemo(() => [i18n.getFixedT("es"), i18n.getFixedT("en")], [i18n]);

  const [fileName, setFileName] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [failure, setFailure] = useState<
    TemplateReadFailure | "tooMany" | "tooManyInstalments" | null
  >(null);
  const [request, setRequest] = useState<imports.TemplateImportRequest | null>(null);
  const [localIssues, setLocalIssues] = useState<LocalIssue[]>([]);
  /** Names of categories the file uses that don't exist: created as the person's own on confirm (specs/044). */
  const [pendingCategories, setPendingCategories] = useState<string[]>([]);
  const queryClient = useQueryClient();
  const [modes, setModes] = useState<Record<string, imports.BalanceMode>>({});
  const [commitIssue, setCommitIssue] = useState<ShownIssue | null>(null);
  const [read, setRead] = useState<TemplateSheetsRead | null>(null);
  const [importMode, setImportMode] = useState<imports.TemplateImportMode>("MERGE");
  const [confirmText, setConfirmText] = useState("");
  /** The file is a template of ONE account: it can only add, never replace everything. */
  const [scoped, setScoped] = useState(false);

  const defined = (id: string) => request?.accounts.find((a) => a.id === id);
  const accountName = (id: string) =>
    refs.accounts.find((a) => a.id === id)?.name ?? defined(id)?.name ?? id;
  const accountType = (id: string) =>
    refs.accounts.find((a) => a.id === id)?.type ?? defined(id)?.type;
  const sheetName = (sheet: string) => t(sheetNameKey(sheet));

  function reset() {
    setFileName(null);
    setFailure(null);
    setRequest(null);
    setLocalIssues([]);
    setModes({});
    setCommitIssue(null);
    setRead(null);
    setImportMode("MERGE");
    setConfirmText("");
    setScoped(false);
    preview.reset();
    idempotencyKey.reset();
  }

  const totalRows = (body: imports.TemplateImportRequest) =>
    imports.TEMPLATE_SHEET_KEYS.reduce((n, k) => n + body[k].length, 0);

  /** Resolves the read file under a mode and asks the server for its preview. */
  function apply(file: TemplateSheetsRead, mode: imports.TemplateImportMode) {
    const resolved = resolveTemplate(file, refs, labelers, mode, { createUnknownCategories: true });
    setPendingCategories(resolved.pendingCategories);
    setImportMode(mode);
    setModes({});
    setConfirmText("");
    setCommitIssue(null);
    idempotencyKey.reset();
    preview.reset();
    if (totalRows(resolved.request) > imports.TEMPLATE_IMPORT_MAX_ROWS) {
      setFailure("tooMany");
      return;
    }
    if (
      imports.templateInstalmentCount(resolved.request.plans) >
      imports.TEMPLATE_IMPORT_MAX_INSTALMENTS
    ) {
      setFailure("tooManyInstalments");
      return;
    }
    setRequest(resolved.request);
    setLocalIssues(resolved.issues);
    // Only a file with nothing wrong locally goes to the server: its problems
    // would only repeat the ones already listed.
    if (resolved.issues.length === 0) preview.mutate(resolved.request);
  }

  function close(next: boolean) {
    if (!next) reset();
    onOpenChange(next);
  }

  function withModes(
    body: imports.TemplateImportRequest,
    next: Record<string, imports.BalanceMode>,
  ): imports.TemplateImportRequest {
    return {
      ...body,
      balanceModes: Object.entries(next).map(([accountId, mode]) => ({ accountId, mode })),
    };
  }

  async function loadFile(file: File) {
    reset();
    setReading(true);
    try {
      const { read: file_, scopeAccountId } = await readTemplateFile(
        file,
        labelers,
        refs.customFields,
      );
      setFileName(file.name);
      setRead(file_);
      setScoped(scopeAccountId !== null);
      const rows = Object.values(file_).flat();
      // One account's template holds only that account: it adds what's new, never replaces.
      if (scopeAccountId !== null) {
        if (rows.every((r) => r.existing)) {
          setFailure("empty");
          return;
        }
        apply(file_, "MERGE");
        return;
      }
      // A pre-filled template with nothing added: only replacing makes sense.
      if (rows.every((r) => r.existing)) {
        if (rows.length === 0) {
          setFailure("empty");
          return;
        }
        apply(file_, "REPLACE");
        return;
      }
      apply(file_, "MERGE");
    } catch (error) {
      setFailure(error instanceof TemplateReadError ? error.reason : "unreadable");
    } finally {
      setReading(false);
    }
  }

  function changeMode(accountId: string, mode: imports.BalanceMode) {
    if (!request) return;
    const next = { ...modes, [accountId]: mode };
    setModes(next);
    idempotencyKey.reset();
    preview.mutate(withModes(request, next));
  }

  /** Creates the categories the file names that don't exist yet and re-resolves it with them. */
  async function withNewCategories(): Promise<imports.TemplateImportRequest | null> {
    if (!request || !read) return request;
    if (pendingCategories.length === 0) return request;
    const created = [];
    try {
      for (const name of pendingCategories)
        created.push(await categoriesApi.create({ name, icon: "star", kind: "BOTH" }));
    } catch (error) {
      toast.error(t(`errors.${error instanceof ApiRequestError ? error.code : "INTERNAL_ERROR"}`));
      return null;
    } finally {
      void queryClient.invalidateQueries({ queryKey: ["categories"] });
    }
    const resolved = resolveTemplate(
      read,
      { ...refs, categories: [...refs.categories, ...created] },
      labelers,
      importMode,
    );
    setPendingCategories([]);
    return resolved.issues.length === 0 ? resolved.request : request;
  }

  async function submit() {
    if (!request) return;
    setCommitIssue(null);
    const body = await withNewCategories();
    if (!body) return;
    commit.mutate(
      { body: withModes(body, modes), idempotencyKey: idempotencyKey.current() },
      {
        onSuccess: () => {
          toast.success(t("import.template.success"));
          close(false);
        },
        onError: (error: unknown) => {
          if (needsStepUp(error, submit)) return;
          if (!(error instanceof ApiRequestError)) {
            toast.error(t("errors.INTERNAL_ERROR"));
            return;
          }
          const message = t(`errors.${error.code}`);
          const match = /^(\w+)\.(\d+)$/.exec(error.field ?? "");
          if (match && imports.TEMPLATE_SHEET_KEYS.includes(match[1] as never)) {
            setCommitIssue({
              sheet: match[1] as imports.TemplateSheetKey,
              row: Number(match[2]),
              message,
            });
          } else {
            toast.error(message);
          }
        },
      },
    );
  }

  const result = preview.data;
  const issues: ShownIssue[] = [
    ...localIssues.map((i) => ({
      sheet: i.sheet,
      row: i.row,
      message: t(`import.template.issues.${i.code}`, {
        column: isCustomColumn(i.column)
          ? (refs.customFields?.find((f) => f.id === fieldIdOf(i.column))?.name ?? i.column)
          : t(columnKey(i.sheet, i.column)),
        value: i.value ?? "",
      }),
    })),
    ...(result?.errors ?? []).map((e) => ({
      sheet: e.sheet,
      row: e.row,
      message: t(`errors.${e.code}`, { defaultValue: e.code }),
    })),
    ...(commitIssue ? [commitIssue] : []),
  ];
  const replacing = importMode === "REPLACE";
  const confirmed =
    !replacing ||
    confirmText.trim().toUpperCase() === t("import.template.ui.replaceConfirmWord").toUpperCase();
  const ready =
    !!request && localIssues.length === 0 && !!result?.valid && !commitIssue && confirmed;
  const busy = preview.isPending || commit.isPending;
  const loaded = !!request || !!failure;

  const failureMessage =
    failure === "tooMany"
      ? t("import.template.tooMany", { max: imports.TEMPLATE_IMPORT_MAX_ROWS })
      : failure === "tooManyInstalments"
        ? t("import.template.tooManyInstalments", { max: imports.TEMPLATE_IMPORT_MAX_INSTALMENTS })
        : failure
          ? withBrand(t(`import.template.${failure === "unreadable" ? "readError" : failure}`))
          : null;

  return (
    <ResponsiveSurface
      open={open}
      onOpenChange={close}
      className="max-w-3xl"
      eyebrow={t("import.template.eyebrow")}
      title={fileName ?? withBrand(t("import.template.panelTitle"))}
      description={fileName ? undefined : t("import.template.panelDescription")}
      footer={
        request ? (
          <div className="flex w-full flex-wrap items-center justify-between gap-3">
            <Button variant="outline" size="sm" onClick={reset}>
              <Upload className="h-4 w-4" aria-hidden />
              {t("import.template.changeFile")}
            </Button>
            <Button
              variant={replacing ? "destructive" : "accent"}
              disabled={!ready || busy}
              onClick={submit}
            >
              {commit.isPending
                ? t("import.template.submitting")
                : replacing
                  ? t("import.template.ui.submitReplace")
                  : t("import.template.submit")}
            </Button>
          </div>
        ) : undefined
      }
    >
      {!loaded ? (
        <div className="mx-auto flex max-w-xl flex-col gap-3 py-6">
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              const file = e.dataTransfer.files[0];
              if (file) void loadFile(file);
            }}
            disabled={reading}
            className={cn(
              "flex flex-col items-center justify-center gap-3 rounded-lg border-2 border-dashed border-border px-6 py-14 text-center transition-colors hover:bg-muted/40",
              dragging && "border-primary bg-primary/5",
            )}
          >
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-chip text-muted-foreground">
              <FileSpreadsheet className="h-6 w-6" aria-hidden />
            </span>
            <span className="text-sm font-medium">
              {reading ? t("import.template.reading") : t("import.template.pickTitle")}
            </span>
            <span className="text-xs text-muted-foreground">{t("import.template.pickHint")}</span>
          </button>
          <input
            ref={inputRef}
            type="file"
            accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            className="hidden"
            aria-label={t("import.template.pickTitle")}
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) void loadFile(file);
            }}
          />
        </div>
      ) : failureMessage ? (
        <div className="mx-auto flex max-w-xl flex-col items-start gap-4 py-6">
          <p role="alert" className="flex items-start gap-2 text-sm text-destructive">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
            {failureMessage}
          </p>
          <Button variant="outline" size="sm" onClick={reset}>
            <Upload className="h-4 w-4" aria-hidden />
            {t("import.template.changeFile")}
          </Button>
        </div>
      ) : (
        <div className="flex flex-col gap-6 pb-2">
          {read ? (
            <section className="flex flex-col gap-3 rounded-xl border border-border bg-muted/30 p-4">
              <h3 className="text-sm font-medium">{t("import.template.ui.modeTitle")}</h3>
              <Segmented
                size="sm"
                variant="neutral"
                aria-label={t("import.template.ui.modeTitle")}
                value={importMode}
                onChange={(mode) => apply(read, mode)}
                options={[
                  { value: "MERGE", label: t("import.template.ui.modeMerge") },
                  {
                    value: "REPLACE",
                    label: t("import.template.ui.modeReplace"),
                    disabled: scoped,
                    disabledReason: t("import.template.ui.scopedNoReplace"),
                  },
                ]}
              />
              <p className="text-xs text-muted-foreground">
                {scoped
                  ? t("import.template.ui.scopedNoReplace")
                  : replacing
                    ? t("import.template.ui.modeReplaceHint")
                    : t("import.template.ui.modeMergeHint")}
              </p>
            </section>
          ) : null}

          {issues.length > 0 ? (
            <section role="alert" className="flex flex-col gap-2">
              <h3 className="flex items-center gap-2 text-sm font-medium text-destructive">
                <AlertTriangle className="h-4 w-4" aria-hidden />
                {t("import.template.issuesTitle", { count: issues.length })}
              </h3>
              <p className="text-xs text-muted-foreground">{t("import.template.issuesHint")}</p>
              <ul className="scrollbar-thin max-h-72 overflow-auto rounded-md border border-border bg-card text-sm">
                {issues.map((issue, i) => (
                  <li key={i} className="border-b border-border px-3 py-2 last:border-b-0">
                    {t("import.template.issueLine", {
                      sheet: sheetName(issue.sheet),
                      row: issue.row,
                      message: issue.message,
                    })}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {preview.isError && !result ? (
            <section
              role="alert"
              className="flex flex-col items-start gap-3 rounded-xl border border-destructive/40 bg-destructive/5 p-4"
            >
              <p className="flex items-start gap-2 text-sm text-destructive">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                <span>
                  {t("import.template.ui.previewFailed")}{" "}
                  {t(
                    `errors.${preview.error instanceof ApiRequestError ? preview.error.code : "INTERNAL_ERROR"}`,
                    { defaultValue: t("errors.INTERNAL_ERROR") },
                  )}
                </span>
              </p>
              {read ? (
                <Button variant="outline" size="sm" onClick={() => apply(read, importMode)}>
                  {t("common.retry")}
                </Button>
              ) : null}
            </section>
          ) : null}

          {preview.isPending && !result ? (
            <p className="text-sm text-muted-foreground">{t("import.template.validating")}</p>
          ) : null}

          {result && localIssues.length === 0 ? (
            <>
              {pendingCategories.length > 0 ? (
                <p className="rounded-md bg-muted/50 px-3 py-2 text-sm">
                  {t("import.template.ui.newCategories", {
                    count: pendingCategories.length,
                    names: pendingCategories.join(", "),
                  })}
                </p>
              ) : null}
              <section className="flex flex-col gap-2">
                <h3 className="text-sm font-medium">{t("import.template.summaryTitle")}</h3>
                <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {imports.TEMPLATE_SHEET_KEYS.filter((k) => result.counts[k] > 0).map((k) => (
                    <li
                      key={k}
                      className="flex items-baseline justify-between gap-2 rounded-md bg-muted/50 px-3 py-2 text-sm"
                    >
                      <span className="text-muted-foreground">{sheetName(k)}</span>
                      <span className="font-medium tabular-nums">{result.counts[k]}</span>
                    </li>
                  ))}
                </ul>
              </section>

              {result.accounts.length > 0 ? (
                <section className="flex flex-col gap-3">
                  <div>
                    <h3 className="text-sm font-medium">{t("import.template.accountsTitle")}</h3>
                    <p className="text-xs text-muted-foreground">{t("import.template.modeHint")}</p>
                  </div>
                  <ul className="flex flex-col divide-y divide-border rounded-md border border-border">
                    {result.accounts.map((a) => {
                      const money = (v: string) =>
                        formatMoney(v, { currency: a.currency, locale: i18n.language });
                      // A credit card account holds no cash: its figure is the credit used.
                      const credit = accountType(a.accountId) === "CREDIT_CARD";
                      return (
                        <li
                          key={a.accountId}
                          className="flex flex-wrap items-center justify-between gap-3 px-3 py-2.5"
                        >
                          <div className="flex min-w-0 flex-col">
                            <span className="flex items-center gap-2 truncate text-sm font-medium">
                              {accountName(a.accountId)}
                              {defined(a.accountId) ? (
                                <span className="rounded-full bg-chip px-1.5 text-xs sm:text-[11px] font-normal text-muted-foreground">
                                  {t("import.template.ui.newAccount")}
                                </span>
                              ) : null}
                            </span>
                            <span className="text-xs text-muted-foreground">
                              {t("import.template.net")}:{" "}
                              <span className="tabular-nums">
                                {money(credit ? a.netCredit : a.netCash)}
                              </span>
                              {" · "}
                              {credit
                                ? t("import.template.creditUsedAfter")
                                : t("import.template.balanceAfter")}
                              :{" "}
                              <span className="tabular-nums">
                                {money(credit ? a.creditUsedAfter : a.balanceAfter)}
                              </span>
                            </span>
                          </div>
                          {defined(a.accountId) ? null : (
                            <Segmented
                              size="sm"
                              variant="neutral"
                              aria-label={accountName(a.accountId)}
                              value={a.mode}
                              onChange={(mode) => changeMode(a.accountId, mode)}
                              options={[
                                { value: "INCLUDED", label: t("import.template.modeIncluded") },
                                { value: "ADD", label: t("import.template.modeAdd") },
                              ]}
                            />
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </section>
              ) : null}

              {replacing && result.replaces ? (
                <section className="flex flex-col gap-3 rounded-md border border-destructive/40 bg-destructive/5 p-3">
                  <h3 className="flex items-center gap-2 text-sm font-medium text-destructive">
                    <AlertTriangle className="h-4 w-4" aria-hidden />
                    {t("import.template.ui.replaceTitle")}
                  </h3>
                  <p className="text-sm">
                    {t("import.template.ui.replaceCounts", result.replaces)}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {t("import.template.ui.replaceWarning")}
                  </p>
                  <label className="flex flex-col gap-1.5 text-xs font-medium">
                    {t("import.template.ui.replaceConfirmLabel")}
                    <Input
                      value={confirmText}
                      onChange={(e) => setConfirmText(e.target.value)}
                      autoComplete="off"
                      spellCheck={false}
                    />
                  </label>
                </section>
              ) : (
                <p className="flex items-start gap-2 rounded-md bg-warning/10 p-3 text-sm text-warning">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                  {t("import.template.reimportWarning")}
                </p>
              )}
            </>
          ) : null}
        </div>
      )}
      {stepUpPanel}
    </ResponsiveSurface>
  );
}
