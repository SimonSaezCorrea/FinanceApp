import { ChevronRight, Columns3, Plus } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useSearchParams } from "react-router";
import { toast } from "sonner";

import { customFields } from "@finance/contracts";

import { ApiRequestError } from "@finance/client";
import { Button } from "@finance/ui/src/shared/ui/button";
import { ConfirmModal } from "@finance/ui/src/shared/ui/overlay";
import { useAccounts } from "../../accounts/hooks/useAccounts";
import { cn } from "@finance/ui/src/shared/lib/cn";
import {
  CUSTOM_FIELDS_PANES_MIN_WIDTH,
  useElementWidth,
} from "../../../shared/lib/useElementWidth";
import { PageHeader } from "../../../shared/ui/page-header";
import { ErrorState } from "../../../shared/ui/states";
import { CustomFieldsEmpty } from "../components/CustomFieldsEmpty";
import { exampleForm } from "../lib/examples";
import { CustomFieldsSkeleton } from "../components/CustomFieldsSkeleton";
import { CustomFieldDetail, scopeSentence } from "../components/CustomFieldDetail";
import {
  CustomFieldFormPanel,
  emptyCustomFieldForm,
  formFromField,
  type CustomFieldFormValue,
} from "../components/CustomFieldFormPanel";
import { sendable } from "../lib/fieldValues";
import { ScreenBackBar } from "../../../shared/ui/screen-chrome";
import { useCustomFieldMutations, useCustomFields } from "../hooks/useCustomFields";

function errorMessage(error: unknown, t: (key: string) => string): string {
  return error instanceof ApiRequestError ? t(`errors.${error.code}`) : t("errors.INTERNAL_ERROR");
}

/** Where the open column lives in the URL, so a link or a reload opens the same one. */
const OPEN_PARAM = "columna";

/**
 * "Columnas propias" (specs/036): the person's own fields on their movements, as a list beside
 * the open one's detail (its values, per currency, linked to Movimientos already filtered) — or,
 * narrower than `CUSTOM_FIELDS_PANES_MIN_WIDTH` of its own width, the list alone with each column
 * opening as its own screen. Plus the panel to create, edit or delete them.
 */
export function CustomFieldsRoute() {
  const { t, i18n } = useTranslation();
  const { data, isLoading, isError, error, refetch } = useCustomFields();
  const { data: accounts } = useAccounts({ status: "active" });
  // Every account, inactive too: a column's scope may name one, and its detail says which.
  const { data: allAccounts } = useAccounts();
  const [measure, width] = useElementWidth();
  const panes = width !== null && width >= CUSTOM_FIELDS_PANES_MIN_WIDTH;
  const [searchParams] = useSearchParams();
  const requestedId = searchParams.get(OPEN_PARAM);
  const { create, update, remove } = useCustomFieldMutations();
  const fields = isError ? [] : (data ?? []);

  const [editing, setEditing] = useState<customFields.CustomField | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState<CustomFieldFormValue>(emptyCustomFieldForm);
  const [baseline, setBaseline] = useState<CustomFieldFormValue>(emptyCustomFieldForm);
  const [deleting, setDeleting] = useState<customFields.CustomField | null>(null);

  // The open column: the one in the URL, else (two panes) the first. In one column, none
  // means the list is the screen.
  const requested = fields.find((f) => f.id === requestedId);
  const open = requested ?? (panes ? fields[0] : undefined);
  const detailRef = useRef<HTMLDivElement | null>(null);
  const lastOpenId = useRef(open?.id);
  useEffect(() => {
    if (lastOpenId.current === open?.id) return;
    lastOpenId.current = open?.id;
    if (!requestedId) return;
    detailRef.current?.querySelector<HTMLElement>("h2")?.focus({ preventScroll: true });
    if (!panes) window.scrollTo?.({ top: 0 });
  }, [open?.id, requestedId, panes]);

  // A new column, blank or filled with one of the empty state's examples.
  const openCreate = (start: CustomFieldFormValue = emptyCustomFieldForm()) => {
    setEditing(null);
    setForm(start);
    setBaseline(start);
    setFormOpen(true);
  };
  const openEdit = (field: customFields.CustomField) => {
    const value = formFromField(field);
    setEditing(field);
    setForm(value);
    setBaseline(value);
    setFormOpen(true);
  };

  const submit = () => {
    const defaultField = { type: form.type } as customFields.CustomField;
    const body = {
      name: form.name.trim(),
      type: form.type,
      options:
        form.type === "OPTION" ? form.options.map((o) => ({ ...o, label: o.label.trim() })) : [],
      scope: form.scope,
      defaultValue: sendable(defaultField, form.defaultValue),
      showAsColumn: form.showAsColumn,
    };
    const done = (message: string) => () => {
      toast.success(message);
      setFormOpen(false);
    };
    const onError = (err: unknown) => toast.error(errorMessage(err, t));
    if (editing) {
      const { type, ...rest } = body;
      update.mutate(
        { id: editing.id, body: editing.valueCount > 0 ? rest : { ...rest, type } },
        { onSuccess: done(t("customFields.toast.updated")), onError },
      );
    } else {
      create.mutate(
        { ...body, applyDefaultToExisting: form.applyDefaultToExisting },
        { onSuccess: done(t("customFields.toast.created")), onError },
      );
    }
  };

  const confirmDelete = () => {
    if (!deleting) return;
    remove.mutate(deleting.id, {
      onSuccess: () => {
        toast.success(t("customFields.toast.deleted"));
        setDeleting(null);
      },
      onError: (err: unknown) => toast.error(errorMessage(err, t)),
    });
  };

  // One column with a column open: the detail is its own screen, with the way back on top
  // instead of the page header and its "Nueva columna".
  const detailScreen = !panes && open !== undefined;
  const full = fields.length >= customFields.CUSTOM_FIELD_MAX_FIELDS;

  return (
    <div ref={measure} className="flex flex-col gap-6">
      {detailScreen ? null : (
        <PageHeader
          help="custom-fields"
          title={t("customFields.title")}
          description={t("customFields.subtitle")}
          actions={
            <Button variant="accent" onClick={() => openCreate()} disabled={full}>
              <Plus className="h-4 w-4" aria-hidden />
              {t("customFields.new")}
            </Button>
          }
        />
      )}

      {!panes && !detailScreen && fields.length > 0 ? (
        <div className="-mt-3 flex flex-col gap-2">
          <span className="self-start rounded-full bg-chip px-2.5 py-0.5 text-xs font-medium text-muted-foreground">
            {t("customFields.limit", {
              count: fields.length,
              max: customFields.CUSTOM_FIELD_MAX_FIELDS,
            })}
          </span>
          {full ? (
            <p className="rounded-lg bg-surface2 px-3 py-2.5 text-sm text-muted-foreground">
              {t("customFields.fullHint")}
            </p>
          ) : null}
        </div>
      ) : null}

      {isLoading ? <CustomFieldsSkeleton panes={panes} /> : null}
      {!isLoading && isError ? <ErrorState error={error} onRetry={() => refetch()} /> : null}
      {!isLoading && !isError && fields.length === 0 ? (
        <CustomFieldsEmpty
          onExample={(key) => openCreate(exampleForm(key, t))}
          onCreate={() => openCreate()}
        />
      ) : null}
      <div className={cn("flex gap-6", !panes && "flex-col")}>
        {fields.length > 0 && (panes || !open) ? (
          <nav
            aria-label={t("customFields.listLabel")}
            className={cn("flex flex-col", panes ? "w-72 shrink-0 gap-1" : "gap-2")}
          >
            {fields.map((field) => {
              const active = panes && field.id === open?.id;
              return (
                <Link
                  key={field.id}
                  to={`?${OPEN_PARAM}=${field.id}`}
                  replace={panes}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex min-h-14 items-center gap-3 rounded-xl px-4 py-3 hover:bg-surface2",
                    !panes && "border border-border bg-card",
                    active && "bg-surface2 shadow-[inset_3px_0_0_hsl(var(--primary))]",
                  )}
                >
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="flex items-center gap-2">
                      <span className="truncate font-semibold">{field.name}</span>
                      {!panes && field.showAsColumn ? (
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-primary/15 px-2 py-px text-[11px] font-medium text-primary">
                          <Columns3 className="h-3 w-3" aria-hidden />
                          {t("customFields.inMovements")}
                        </span>
                      ) : null}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {t(`customFields.type.${field.type}`)} ·{" "}
                      {t("customFields.count", { count: field.valueCount })}
                    </span>
                    {panes ? null : (
                      <span className="truncate text-xs text-muted-foreground">
                        {scopeSentence(field, allAccounts ?? [], t, i18n.language)}
                      </span>
                    )}
                  </span>
                  {panes ? null : (
                    <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                  )}
                </Link>
              );
            })}
            {panes ? (
              <p className="px-4 pt-2 text-xs text-dim">
                {t("customFields.limit", {
                  count: fields.length,
                  max: customFields.CUSTOM_FIELD_MAX_FIELDS,
                })}
              </p>
            ) : null}
          </nav>
        ) : null}
        {open ? (
          <div ref={detailRef} className="flex min-w-0 flex-1 flex-col gap-3">
            {panes ? null : <ScreenBackBar to="?" label={t("customFields.title")} />}
            <CustomFieldDetail
              field={open}
              accounts={allAccounts ?? []}
              onEdit={() => openEdit(open)}
              onDelete={() => setDeleting(open)}
              asScreen={!panes}
            />
          </div>
        ) : null}
      </div>

      <CustomFieldFormPanel
        open={formOpen}
        onOpenChange={setFormOpen}
        field={editing ?? undefined}
        value={form}
        onChange={(patch) => setForm((f) => ({ ...f, ...patch }))}
        accounts={accounts ?? []}
        onSubmit={submit}
        submitting={create.isPending || update.isPending}
        dirty={JSON.stringify(form) !== JSON.stringify(baseline)}
      />

      <ConfirmModal
        open={deleting !== null}
        onOpenChange={(open) => !open && setDeleting(null)}
        onConfirm={confirmDelete}
        title={t("customFields.delete.title", { name: deleting?.name ?? "" })}
        description={
          deleting && deleting.valueCount > 0
            ? t("customFields.delete.description", { count: deleting.valueCount })
            : t("customFields.delete.descriptionNone")
        }
        confirmLabel={t("customFields.delete.confirm")}
        loading={remove.isPending}
      />
    </div>
  );
}
