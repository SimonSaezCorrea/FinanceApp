import type { ReactNode } from "react";
import { useState } from "react";

import { CheckSquare, SlidersHorizontal, X } from "lucide-react";
import { useTranslation } from "react-i18next";

import type { accounts, customFields } from "@finance/contracts";

import { Button } from "@finance/ui/src/shared/ui/button";
import { SidePanel } from "@finance/ui/src/shared/ui/overlay";
import { useCategoryCatalog } from "../../reference/hooks/useCategoryCatalog";
import { Switch } from "../../../shared/ui/switch";
import type { CustomFieldFilter as FieldFilter } from "../lib/customFieldFilter";
import { CustomFieldFilter } from "./CustomFieldFilter";
import { DateRangeButton } from "./DateRangeButton";
import { PillSelect } from "./PillSelect";
import type { TransactionViewFilters } from "../lib/transactionMetrics";

interface TransactionFiltersBarProps {
  filters: TransactionViewFilters;
  onChange: (filters: TransactionViewFilters) => void;
  accounts: accounts.BankAccount[];
  /** Categories used in the filtered set — the filter's options. */
  categoryIds: string[];
  /** The person's custom fields and the filter on one of them (lives in the URL). */
  fields: readonly customFields.CustomField[];
  fieldFilter: FieldFilter | undefined;
  onFieldFilterChange: (next: FieldFilter | undefined) => void;
  /** How many movements the current filters show (the panel's "Ver N movimientos"). */
  total: number;
  /** The type switch (Todos / Ingresos / Gastos), kept at hand beside the dates. */
  typeSwitch: ReactNode;
  selecting: boolean;
  onToggleSelecting: () => void;
}

/** "Transferido: No", "Viaje: Sin valor", "Monto: 10–50"… — the chip of a custom-field filter. */
function describeFieldFilter(
  filter: FieldFilter,
  field: customFields.CustomField,
  t: (key: string) => string,
): string {
  const value = (() => {
    switch (filter.mode) {
      case "empty":
        return t("customFields.values.empty");
      case "hasValue":
        return t("customFields.values.hasValue");
      case "text":
        return `“${filter.text}”`;
      case "range":
        return `${filter.min || "…"} – ${filter.max || "…"}`;
      case "value":
        if (field.type === "BOOLEAN")
          return t(filter.value === "true" ? "customFields.values.yes" : "customFields.values.no");
        return field.options.find((o) => o.id === filter.value)?.label ?? filter.value;
    }
  })();
  return `${field.name}: ${value}`;
}

function Chip({
  children,
  onRemove,
  removeLabel,
}: Readonly<{ children: ReactNode; onRemove: () => void; removeLabel: string }>) {
  return (
    <span className="inline-flex h-8 items-center gap-1 rounded-full border bg-card pl-3 pr-1 text-sm">
      <span className="max-w-56 truncate">{children}</span>
      <button
        type="button"
        onClick={onRemove}
        aria-label={removeLabel}
        className="grid h-6 w-6 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <X className="h-3.5 w-3.5" aria-hidden />
      </button>
    </span>
  );
}

function PanelField({ label, children }: Readonly<{ label: string; children: ReactNode }>) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-sm font-medium">{label}</span>
      {children}
    </div>
  );
}

/**
 * The Movimientos filters: what changes most (type, dates) stays on the bar, everything else
 * sits behind "Filtros (n)" in a side panel, and what is active shows as removable chips under
 * the bar — so the bar is one calm line whatever is filtered. "Seleccionar" lives here too: it
 * acts on the list, not on the page.
 */
export function TransactionFiltersBar({
  filters,
  onChange,
  accounts,
  categoryIds,
  fields,
  fieldFilter,
  onFieldFilterChange,
  total,
  typeSwitch,
  selecting,
  onToggleSelecting,
}: Readonly<TransactionFiltersBarProps>) {
  const { t } = useTranslation();
  const { nameOf: categoryName } = useCategoryCatalog();
  const [panelOpen, setPanelOpen] = useState(false);

  const activeAccounts = accounts.filter((a) => a.status === "ACTIVE");
  const inactiveAccounts = accounts.filter((a) => a.status === "INACTIVE");
  const selectedAccount = accounts.find((a) => a.id === filters.bankAccountId);
  const cardOptions = selectedAccount?.cards ?? [];
  const selectedCard = cardOptions.find((c) => c.id === filters.selectedCardId);
  const filterField = fields.find((f) => f.id === fieldFilter?.fieldId);

  const chips: { key: string; label: string; remove: () => void }[] = [];
  if (selectedAccount)
    chips.push({
      key: "account",
      label: selectedAccount.name,
      remove: () => onChange({ ...filters, bankAccountId: undefined, selectedCardId: undefined }),
    });
  if (selectedCard)
    chips.push({
      key: "card",
      label: `••••${selectedCard.last4}`,
      remove: () => onChange({ ...filters, selectedCardId: undefined }),
    });
  if (filters.categoryId)
    chips.push({
      key: "category",
      label: categoryName(filters.categoryId) ?? filters.categoryId,
      remove: () => onChange({ ...filters, categoryId: "" }),
    });
  if (fieldFilter && filterField)
    chips.push({
      key: "field",
      label: describeFieldFilter(fieldFilter, filterField, t),
      remove: () => onFieldFilterChange(undefined),
    });
  if (filters.showInactiveAccounts)
    chips.push({
      key: "inactive",
      label: t("transactions.filters.inactiveChip"),
      remove: () => onChange({ ...filters, showInactiveAccounts: false }),
    });

  const clearAll = () => {
    onChange({
      ...filters,
      bankAccountId: undefined,
      selectedCardId: undefined,
      categoryId: "",
      showInactiveAccounts: false,
    });
    if (fieldFilter) onFieldFilterChange(undefined);
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        {typeSwitch}
        <DateRangeButton
          from={filters.from}
          to={filters.to}
          onChange={({ from, to }) => onChange({ ...filters, from, to })}
        />
        <Button
          variant="outline"
          onClick={() => setPanelOpen(true)}
          aria-label={
            chips.length > 0
              ? `${t("transactions.filters.open")} · ${t("transactions.filters.active", { count: chips.length })}`
              : t("transactions.filters.open")
          }
          className="gap-2"
        >
          <SlidersHorizontal className="h-4 w-4" aria-hidden />
          {t("transactions.filters.open")}
          {chips.length > 0 ? (
            <span className="grid h-5 min-w-5 place-items-center rounded-full bg-primary px-1.5 text-xs font-semibold text-primary-foreground">
              {chips.length}
            </span>
          ) : null}
        </Button>
        <Button
          variant={selecting ? "secondary" : "ghost"}
          aria-pressed={selecting}
          onClick={onToggleSelecting}
          className="ml-auto gap-2"
        >
          <CheckSquare className="h-4 w-4" aria-hidden />
          {selecting ? t("customFields.bulk.cancel") : t("customFields.bulk.select")}
        </Button>
      </div>

      {chips.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2">
          {chips.map((chip) => (
            <Chip
              key={chip.key}
              onRemove={chip.remove}
              removeLabel={t("transactions.filters.remove", { name: chip.label })}
            >
              {chip.label}
            </Chip>
          ))}
          <button
            type="button"
            onClick={clearAll}
            className="h-8 rounded-md px-2 text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
          >
            {t("transactions.filters.clearAll")}
          </button>
        </div>
      ) : null}

      <SidePanel
        open={panelOpen}
        onOpenChange={setPanelOpen}
        size="compact"
        nested={false}
        title={t("transactions.filters.title")}
        description={t("transactions.filters.description")}
        footer={
          <div className="flex items-center justify-between gap-2">
            <Button variant="ghost" onClick={clearAll} disabled={chips.length === 0}>
              {t("transactions.filters.clearAll")}
            </Button>
            <Button onClick={() => setPanelOpen(false)}>
              {t("transactions.filters.show", { count: total })}
            </Button>
          </div>
        }
      >
        <div className="flex flex-col gap-5">
          <PanelField label={t("transactions.filters.accountLabel")}>
            <PillSelect
              value={filters.bankAccountId ?? ""}
              onChange={(value) =>
                onChange({
                  ...filters,
                  bankAccountId: value || undefined,
                  selectedCardId: undefined,
                })
              }
              label={t("transactions.filters.accountLabel")}
            >
              <option value="">{t("transactions.filters.allAccounts")}</option>
              {activeAccounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
              {filters.showInactiveAccounts &&
                inactiveAccounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {`${a.name} (${t("accounts.status.INACTIVE")})`}
                  </option>
                ))}
            </PillSelect>
          </PanelField>

          <PanelField label={t("transactions.filters.cardLabel")}>
            <PillSelect
              value={filters.selectedCardId ?? ""}
              onChange={(value) => onChange({ ...filters, selectedCardId: value || undefined })}
              disabled={cardOptions.length === 0}
              label={t("transactions.filters.cardLabel")}
            >
              <option value="">{t("transactions.form.selectCard")}</option>
              {cardOptions.map((c) => (
                <option key={c.id} value={c.id}>
                  {`••••${c.last4} · ${c.name}`}
                </option>
              ))}
            </PillSelect>
          </PanelField>

          <PanelField label={t("transactions.filters.category")}>
            <PillSelect
              value={filters.categoryId}
              onChange={(value) => onChange({ ...filters, categoryId: value })}
              label={t("transactions.filters.category")}
            >
              <option value="">{t("transactions.filters.allCategories")}</option>
              {[...categoryIds]
                // The API returns them by id; the user reads them by name.
                .sort((a, b) => (categoryName(a) ?? "").localeCompare(categoryName(b) ?? ""))
                .map((id) => (
                  <option key={id} value={id}>
                    {categoryName(id) ?? id}
                  </option>
                ))}
            </PillSelect>
          </PanelField>

          {fields.length > 0 ? (
            <PanelField label={t("transactions.filters.customField")}>
              <CustomFieldFilter
                fields={fields}
                value={fieldFilter}
                onChange={onFieldFilterChange}
              />
            </PanelField>
          ) : null}

          <label className="flex cursor-pointer items-center justify-between gap-3 border-t pt-4">
            <span className="text-sm">{t("transactions.filters.showInactive")}</span>
            <Switch
              checked={filters.showInactiveAccounts}
              onCheckedChange={(checked) => onChange({ ...filters, showInactiveAccounts: checked })}
              aria-label={t("transactions.filters.showInactive")}
            />
          </label>
        </div>
      </SidePanel>
    </div>
  );
}
