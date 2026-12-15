import { useState } from "react";
import { X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import { customFields as rules, type customFields } from "@finance/contracts";
import { formatMoney, subtractMoney } from "@finance/money";

import { ApiRequestError } from "@finance/client";
import { Button } from "@finance/ui/src/shared/ui/button";
import { ConfirmModal } from "@finance/ui/src/shared/ui/overlay";
import { cn } from "@finance/ui/src/shared/lib/cn";
import { SELECTION_BAR } from "../../../shared/ui/selection-bar";
import { useIdempotencyKey } from "../../../shared/hooks/useIdempotencyKey";
import { customFieldsApi } from "../../custom-fields/api/customFieldsApi";
import { useFieldValueMutations } from "../../custom-fields/hooks/useCustomFields";
import { sendable } from "../../custom-fields/lib/fieldValues";
import { PillSelect } from "./PillSelect";

type Value = customFields.CustomFieldValue;

export interface SelectionTotals {
  currency: string;
  income: string;
  expense: string;
}

interface Props {
  fields: readonly customFields.CustomField[];
  /** The field the action gives a value to. The route owns it: while selecting, the list
   * only shows the movements this field applies to. */
  fieldId: string;
  onFieldChange: (fieldId: string) => void;
  /** Movements picked one by one. Ignored while `allFiltered`. */
  selectedIds: readonly string[];
  /** "Seleccionar todos los del filtro": the action covers every movement the
   * current filter shows, loaded or not, less any unticked afterwards. */
  allFiltered: boolean;
  /** What the action covers: the picked ids, or the filter with its exceptions. */
  target: customFields.AssignmentTarget;
  /** How many movements `target` holds. */
  count: number;
  /** The filter's movement count (its summary). */
  filteredTotal: number;
  onSelectAllFiltered: () => void;
  onDone: () => void;
  onCancel: () => void;
  /** Income and expense of the selection, one entry per currency. */
  totals: readonly SelectionTotals[];
}

/** "Los 70 movimientos del filtro", "69 de los 70 del filtro" or "19 seleccionados". */
function selectionLabel(
  t: (key: string, options?: Record<string, unknown>) => string,
  allFiltered: boolean,
  count: number,
  filteredTotal: number,
): string {
  if (!allFiltered) return t("customFields.bulk.selected", { count });
  if (count === filteredTotal) return t("customFields.bulk.allFilteredOn", { count });
  return t("customFields.bulk.allFilteredExcept", { count, total: filteredTotal });
}

/** Floats at the bottom of the screen (above the phone's tab bar) while the list scrolls under
 * it, so selecting never pushes the table down. */
const FLOATING = `sticky bottom-4 z-20 mx-auto flex w-fit max-w-full flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2 ${SELECTION_BAR} max-sm:bottom-[calc(5.25rem+env(safe-area-inset-bottom,0px))]`;

const Divider = () => <span className="hidden h-6 w-px bg-border sm:block" aria-hidden />;

const errorText = (err: unknown, t: (k: string) => string) =>
  err instanceof ApiRequestError ? t(`errors.${err.code}`) : t("errors.INTERNAL_ERROR");

/**
 * The selection mode's action bar (specs/036, US4): pick a field and a value and
 * give it to every selected movement — or to every movement of the filter. More
 * than 20 asks first, saying how many hold another value (FR-016a); afterwards a
 * notice offers "Deshacer" for ~10 s (FR-016b).
 */
export function BulkAssignBar({
  fields,
  fieldId,
  onFieldChange,
  selectedIds,
  allFiltered,
  target,
  count,
  filteredTotal,
  onSelectAllFiltered,
  onDone,
  onCancel,
  totals,
}: Readonly<Props>) {
  const { t, i18n } = useTranslation();
  const { assign, revert } = useFieldValueMutations();
  const idempotencyKey = useIdempotencyKey();
  const [raw, setRaw] = useState("");
  const [confirm, setConfirm] = useState<customFields.AssignmentPreview | null>(null);
  const field = fields.find((f) => f.id === fieldId);

  if (fields.length === 0) {
    return (
      <div className={cn(FLOATING, "text-sm")}>
        <span className="px-1 text-muted-foreground">{t("customFields.bulk.noFields")}</span>
        <CloseButton onClick={onCancel} label={t("customFields.bulk.cancel")} />
      </div>
    );
  }

  const value = (): Value | null => {
    if (!field || raw === "") return null;
    if (field.type === "BOOLEAN") return raw === "true";
    return sendable(field, raw);
  };
  const body = (): customFields.AssignValuesRequest => ({
    target,
    value: value(),
  });

  const run = () => {
    if (!field) return;
    const request = body();
    assign.mutate(
      { fieldId: field.id, body: request, idempotencyKey: idempotencyKey.current() },
      {
        onSuccess: (result) => {
          idempotencyKey.reset();
          setConfirm(null);
          onDone();
          if (result.skipped > 0)
            toast.info(t("customFields.bulk.skipped", { count: result.skipped }));
          if (result.changed === 0) {
            toast.info(t("customFields.bulk.nothingChanged"));
            return;
          }
          toast.success(t("customFields.bulk.done", { count: result.changed }), {
            duration: 10_000,
            action: {
              label: t("customFields.bulk.undo"),
              onClick: () =>
                revert.mutate(
                  {
                    fieldId: field.id,
                    body: { appliedValue: request.value, restore: result.previous },
                  },
                  {
                    onSuccess: () => toast.success(t("customFields.bulk.undone")),
                    onError: (err) => toast.error(errorText(err, t)),
                  },
                ),
            },
          });
        },
        onError: (err) => toast.error(errorText(err, t)),
      },
    );
  };

  const apply = async () => {
    if (!field) return;
    if (count <= rules.CUSTOM_FIELD_BULK_CONFIRM_THRESHOLD) return run();
    try {
      setConfirm(await customFieldsApi.previewAssignment(field.id, body()));
    } catch (err) {
      toast.error(errorText(err, t));
    }
  };

  return (
    <div role="region" aria-label={t("customFields.bulk.selected", { count })} className={FLOATING}>
      <span className="px-1 text-sm font-semibold tabular-nums">
        {selectionLabel(t, allFiltered, count, filteredTotal)}
      </span>
      {!allFiltered && filteredTotal > selectedIds.length ? (
        <Button variant="ghost" size="sm" onClick={onSelectAllFiltered}>
          {t("customFields.bulk.allFiltered", { count: filteredTotal })}
        </Button>
      ) : null}
      {totals.length > 0 ? (
        <>
          <Divider />
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
            {totals.map((c) => (
              <SelectionStats key={c.currency} totals={c} locale={i18n.language} />
            ))}
          </div>
        </>
      ) : null}
      <Divider />
      <div className="flex flex-wrap items-center gap-2">
        <PillSelect
          value={fieldId}
          onChange={(id) => {
            onFieldChange(id);
            setRaw("");
          }}
          label={t("customFields.bulk.field")}
        >
          {fields.map((f) => (
            <option key={f.id} value={f.id}>
              {f.name}
            </option>
          ))}
        </PillSelect>

        {field && (field.type === "BOOLEAN" || field.type === "OPTION") ? (
          <PillSelect value={raw} onChange={setRaw} label={t("customFields.bulk.value")}>
            <option value="">{t("customFields.values.empty")}</option>
            {field.type === "BOOLEAN" ? (
              <>
                <option value="true">{t("customFields.values.yes")}</option>
                <option value="false">{t("customFields.values.no")}</option>
              </>
            ) : (
              field.options.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label}
                </option>
              ))
            )}
          </PillSelect>
        ) : (
          <input
            className="h-9 w-36 rounded-md border bg-card px-3 text-base sm:text-sm"
            type={field?.type === "DATE" ? "date" : "text"}
            inputMode={field?.type === "NUMBER" ? "decimal" : undefined}
            value={raw}
            onChange={(e) =>
              setRaw(field?.type === "NUMBER" ? e.target.value.replace(",", ".") : e.target.value)
            }
            placeholder={t("customFields.values.empty")}
            aria-label={t("customFields.bulk.value")}
          />
        )}

        <Button size="sm" onClick={() => void apply()} disabled={count === 0 || assign.isPending}>
          {t("customFields.bulk.apply")}
        </Button>
      </div>
      <CloseButton onClick={onCancel} label={t("customFields.bulk.cancel")} />

      <ConfirmModal
        open={confirm !== null}
        onOpenChange={(open) => !open && setConfirm(null)}
        onConfirm={run}
        destructive={false}
        loading={assign.isPending}
        title={t("customFields.bulk.confirmTitle", { count: confirm?.inScope ?? 0 })}
        description={[
          confirm && confirm.withOtherValue > 0
            ? t("customFields.bulk.confirmOther", { count: confirm.withOtherValue })
            : "",
          confirm && confirm.outOfScope > 0
            ? t("customFields.bulk.confirmSkipped", { count: confirm.outOfScope })
            : "",
        ]
          .filter(Boolean)
          .join(" ")}
        confirmLabel={t("customFields.bulk.apply")}
      />
    </div>
  );
}

function CloseButton({ onClick, label }: Readonly<{ onClick: () => void; label: string }>) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <X className="h-4 w-4" aria-hidden />
    </button>
  );
}

/**
 * What the selection adds up to in one currency: only Gastos when nothing selected is income,
 * only Ingresos when nothing is an expense, and Total · Ingresos · Gastos when there are both.
 */
function SelectionStats({ totals, locale }: Readonly<{ totals: SelectionTotals; locale: string }>) {
  const { t } = useTranslation();
  const hasIncome = Number(totals.income) !== 0;
  const hasExpense = Number(totals.expense) !== 0;
  const money = (amount: string) => formatMoney(amount, { currency: totals.currency, locale });
  const net = subtractMoney(totals.income, totals.expense);
  const netNegative = Number(net) < 0;
  return (
    <dl className="flex items-center gap-4">
      {hasIncome && hasExpense ? (
        <Stat label={t("customFields.bulk.total")}>
          <span className={netNegative ? "text-destructive" : "text-success"}>
            {netNegative ? "−" : "+"}
            {money(net.replace(/^-/, ""))}
          </span>
        </Stat>
      ) : null}
      {hasIncome ? (
        <Stat label={t("transactions.kpi.income")}>
          <span className="text-success">{money(totals.income)}</span>
        </Stat>
      ) : null}
      {hasExpense ? (
        <Stat label={t("transactions.kpi.expense")}>
          <span className="text-destructive">{money(totals.expense)}</span>
        </Stat>
      ) : null}
    </dl>
  );
}

function Stat({ label, children }: Readonly<{ label: string; children: React.ReactNode }>) {
  return (
    <div className="flex flex-col leading-tight">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-sm font-semibold tabular-nums">{children}</dd>
    </div>
  );
}
