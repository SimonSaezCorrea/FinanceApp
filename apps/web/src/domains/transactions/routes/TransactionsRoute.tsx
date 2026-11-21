import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router";

import { toast } from "sonner";

import { PageHeader } from "../../../shared/ui/page-header";
import { Segmented } from "../../../shared/ui/segmented";
import { useAccounts } from "../../accounts/hooks/useAccounts";
import { TransactionDeleteConfirm } from "../components/TransactionDeleteConfirm";
import { TransactionCreateModal } from "../components/TransactionCreateModal";
import { TransactionDetailModal } from "../components/TransactionDetailModal";
import { TransactionKpiStrip } from "../components/TransactionKpiStrip";
import { TransactionFiltersBar } from "../components/TransactionFiltersBar";
import { TransactionTable } from "../components/TransactionTable";
import { MovementsTableSkeleton } from "../components/MovementsTableSkeleton";
import { useInfiniteTransactions, useTransactionsSummary } from "../hooks/useTransactions";
import { useTransactionMutations } from "../hooks/useTransactionMutations";
import { endOfMonth, isFullMonthRange, startOfMonth } from "../lib/transactionMetrics";
import type { TransactionViewFilters } from "../lib/transactionMetrics";
import type { transactions } from "@finance/contracts";
import { addMoney, subtractMoney } from "@finance/money";
import { formatDateRangeLabel } from "../components/DateRangeButton";
import { BulkAssignBar } from "../components/BulkAssignBar";
import { useCustomFields } from "../../custom-fields/hooks/useCustomFields";
import { NewMovementButton } from "../../movement-templates/components/NewMovementButton";
import { TemplateFormModal } from "../../movement-templates/components/TemplateFormModal";
import { TemplateShortcuts } from "../../movement-templates/components/TemplateShortcuts";
import { useMovementTemplates } from "../../movement-templates/hooks/useMovementTemplates";
import {
  filterFromSearchParams,
  toApiFilter,
  writeSearchParams,
  type CustomFieldFilter as FieldFilter,
} from "../lib/customFieldFilter";

const now = new Date();

const DEFAULT_FILTERS: TransactionViewFilters = {
  categoryId: "",
  showInactiveAccounts: false,
  from: startOfMonth(now),
  to: endOfMonth(now),
};

export function TransactionsRoute() {
  const { t, i18n } = useTranslation();
  const [modalOpen, setModalOpen] = useState(false);
  const [editTx, setEditTx] = useState<transactions.Transaction | null>(null);
  const [duplicateTx, setDuplicateTx] = useState<transactions.Transaction | null>(null);
  // Set at OPEN time by whichever entry point triggered the form, and left
  // alone while it's open or mid-close-animation — flipping it on close would
  // move the form to a different JSX parent (top-level vs. nested in the
  // detail panel) in the very render that starts the exit animation, which
  // remounts it instead of letting it animate out.
  const [formNested, setFormNested] = useState(false);
  // Just saved: the table points it out for a moment, since a movement dated
  // earlier than the ones on screen does NOT land at the top.
  const [savedId, setSavedId] = useState<string | null>(null);
  const [deleteTx, setDeleteTx] = useState<transactions.Transaction | null>(null);
  const [detailTx, setDetailTx] = useState<transactions.Transaction | null>(null);
  // The custom field filter lives in the URL (the "Columnas propias" summary links to it).
  // Arriving with one, the list is not narrowed to this month: what is pending is
  // pending whenever it happened.
  const [searchParams, setSearchParams] = useSearchParams();
  const [fieldFilter, setFieldFilterState] = useState<FieldFilter | undefined>(() =>
    filterFromSearchParams(searchParams),
  );
  const [filters, setFilters] = useState<TransactionViewFilters>(() =>
    filterFromSearchParams(searchParams)
      ? { ...DEFAULT_FILTERS, from: undefined, to: undefined }
      : DEFAULT_FILTERS,
  );
  const { remove } = useTransactionMutations();
  const { data: fieldList } = useCustomFields();
  const fields = fieldList ?? [];
  const columnFields = fields.filter((f) => f.showAsColumn);

  // Selection mode (specs/036): bulk assignment of a column's value.
  const [selecting, setSelecting] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [allFiltered, setAllFiltered] = useState(false);
  // With "todos los del filtro" on, what the person unticks afterwards: the action covers the
  // filter except these (the unloaded rows stay selected).
  const [exceptIds, setExceptIds] = useState<Set<string>>(new Set());
  // The field the bulk action targets: the one picked in its bar, else the one the list is
  // filtered by, else the first.
  const [pickedBulkField, setPickedBulkField] = useState("");
  const bulkFieldId =
    [pickedBulkField, fieldFilter?.fieldId, fields[0]?.id].find(
      (id) => id && fields.some((f) => f.id === id),
    ) ?? "";
  const clearSelection = () => {
    setSelectedIds(new Set());
    setAllFiltered(false);
    setExceptIds(new Set());
  };
  const stopSelecting = () => {
    clearSelection();
    setSelecting(false);
  };
  const setFieldFilter = (next: FieldFilter | undefined) => {
    setFieldFilterState(next);
    clearSelection();
    setSearchParams(
      (prev) => {
        const params = new URLSearchParams(prev);
        writeSearchParams(params, next);
        return params;
      },
      { replace: true },
    );
  };
  const changeFilters = (next: TransactionViewFilters) => {
    setFilters(next);
    clearSelection();
  };

  // Fetch all accounts once; FiltersBar handles active/inactive grouping
  const accountsQuery = useAccounts();
  const accounts = accountsQuery.data ?? [];

  const apiAccountId = filters.selectedCardId ? undefined : filters.bankAccountId;
  // The category is a server-side filter: with the list paginated, matching in
  // the browser would only ever search the pages already loaded.
  const apiFilters = {
    type: filters.type,
    bankAccountId: apiAccountId,
    cardId: filters.selectedCardId,
    from: filters.from,
    to: filters.to,
    categoryId: filters.categoryId || undefined,
    ...toApiFilter(fieldFilter),
    // While selecting, only the movements the bulk action's field applies to: the rest
    // can't take its value, so they are neither listed nor counted in "todos los del filtro".
    ...(selecting && bulkFieldId ? { inScopeOf: bulkFieldId } : {}),
  };
  const txQuery = useInfiniteTransactions(apiFilters);
  // Count, per-currency totals and the category options describe the whole
  // filtered set, so they come from the aggregate endpoint rather than from
  // however many pages happen to be loaded.
  const summaryQuery = useTransactionsSummary(apiFilters);

  const visibleTxs = useMemo(
    () => txQuery.data?.pages.flatMap((p) => p.items) ?? [],
    [txQuery.data],
  );

  const categoryIds = summaryQuery.data?.categoryIds ?? [];

  const filteredTotal = summaryQuery.data?.total ?? 0;
  const selectionCount = allFiltered
    ? Math.max(0, filteredTotal - exceptIds.size)
    : selectedIds.size;
  // Income and expense of what is selected, per currency (the floating bar shows them).
  const selectionTotals = useMemo(() => {
    const byCurrency = new Map<string, { currency: string; income: string; expense: string }>();
    const add = (tx: transactions.Transaction, sign: 1 | -1) => {
      const row = byCurrency.get(tx.currency) ?? {
        currency: tx.currency,
        income: "0",
        expense: "0",
      };
      const op = sign === 1 ? addMoney : subtractMoney;
      byCurrency.set(
        tx.currency,
        tx.type === "INCOME"
          ? { ...row, income: op(row.income, tx.amount) }
          : { ...row, expense: op(row.expense, tx.amount) },
      );
    };
    if (!allFiltered) {
      for (const tx of visibleTxs) if (selectedIds.has(tx.id)) add(tx, 1);
    } else if (!txQuery.hasNextPage) {
      // Everything is loaded: the rows themselves, less what was unticked.
      for (const tx of visibleTxs) if (!exceptIds.has(tx.id)) add(tx, 1);
    } else {
      // Not all loaded: the filter's own totals, less what was unticked (always loaded rows).
      for (const c of summaryQuery.data?.currencyTotals ?? []) byCurrency.set(c.currency, { ...c });
      for (const tx of visibleTxs) if (exceptIds.has(tx.id)) add(tx, -1);
    }
    return [...byCurrency.values()].filter(
      (c) => Number(c.income) !== 0 || Number(c.expense) !== 0,
    );
  }, [allFiltered, selectedIds, exceptIds, visibleTxs, txQuery.hasNextPage, summaryQuery.data]);
  // Every movement the filter shows, without paging: what "todos los del filtro" means.
  const bulkFilter = apiFilters;
  const bulkTarget = allFiltered
    ? { filter: bulkFilter, ...(exceptIds.size > 0 ? { exceptIds: [...exceptIds] } : {}) }
    : { ids: [...selectedIds] };

  const periodLabel = useMemo(() => {
    const count = summaryQuery.data?.total ?? 0;
    if (isFullMonthRange(filters.from, filters.to)) {
      const month = new Date(filters.from!).toLocaleDateString(i18n.language, {
        month: "long",
        year: "numeric",
        timeZone: "UTC",
      });
      return t("transactions.subtitle", { month, count });
    }
    if (filters.from || filters.to) {
      const range = formatDateRangeLabel(filters.from, filters.to, i18n.language);
      return t("transactions.subtitleRange", { range, count });
    }
    return t("transactions.subtitleAll", { count });
  }, [filters.from, filters.to, summaryQuery.data?.total, t, i18n.language]);

  const segmentedOptions: { value: transactions.TransactionType | "ALL"; label: string }[] = [
    { value: "ALL", label: t("transactions.filters.all") },
    { value: "INCOME", label: t("transactions.filters.income") },
    { value: "EXPENSE", label: t("transactions.filters.expense") },
  ];

  function handleSegment(value: transactions.TransactionType | "ALL") {
    setFilters((f) => ({ ...f, type: value === "ALL" ? undefined : value }));
  }

  // Plantillas (canvas design O): picked from "Nuevo movimiento ▾" or the shortcuts strip,
  // the form opens already filled with the template.
  const { data: templateList } = useMovementTemplates();
  const templates = templateList ?? [];
  const [templateId, setTemplateId] = useState<string | null>(null);
  const [templateFormOpen, setTemplateFormOpen] = useState(false);
  const openNew = (fromTemplate: string | null = null) => {
    setEditTx(null);
    setDuplicateTx(null);
    setFormNested(false);
    setTemplateId(fromTemplate);
    setModalOpen(true);
  };

  const createModal = (
    <TransactionCreateModal
      open={modalOpen}
      onOpenChange={(next) => {
        setModalOpen(next);
        if (!next) setTemplateId(null);
      }}
      initialTemplateId={editTx || duplicateTx ? undefined : (templateId ?? undefined)}
      initial={editTx ?? undefined}
      duplicateFrom={duplicateTx ?? undefined}
      // Full-size even when nested in the detail panel (unlike `CardFormPanel`'s
      // "compact" convention) — a movement's edit form is substantial enough
      // that narrowing it to make room for the detail behind would cramp it
      // for no benefit; the detail isn't meant to stay visible alongside it.
      // `nested` still elevates its z-index above the detail panel it was
      // opened from, so it overlaps it fully instead of stacking behind.
      size="default"
      nested={formNested}
      onSaved={setSavedId}
    />
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        help="transactions"
        title={t("transactions.title")}
        description={periodLabel}
        actions={
          <NewMovementButton
            templates={templates}
            onNew={() => openNew()}
            onUseTemplate={(id) => openNew(id)}
          />
        }
      />

      <TemplateShortcuts
        templates={templates}
        onUse={(id) => openNew(id)}
        onCreate={() => setTemplateFormOpen(true)}
      />

      <TransactionKpiStrip
        currencyTotals={summaryQuery.data?.currencyTotals ?? []}
        from={filters.from}
        to={filters.to}
      />

      <TransactionFiltersBar
        filters={filters}
        onChange={changeFilters}
        accounts={accounts}
        categoryIds={categoryIds}
        fields={fields}
        fieldFilter={fieldFilter}
        onFieldFilterChange={setFieldFilter}
        total={filteredTotal}
        selecting={selecting}
        onToggleSelecting={() => (selecting ? stopSelecting() : setSelecting(true))}
        typeSwitch={
          <Segmented
            value={filters.type ?? "ALL"}
            onChange={handleSegment}
            options={segmentedOptions}
            aria-label={t("transactions.filters.all")}
          />
        }
      />

      {txQuery.isLoading ? (
        <MovementsTableSkeleton showCategoryColumn={false} showTypeColumn={false} />
      ) : (
        <TransactionTable
          highlightId={savedId}
          transactions={txQuery.isError ? [] : visibleTxs}
          accounts={accounts}
          showCategoryColumn={false}
          showTypeColumn={false}
          onEdit={(tx) => {
            setEditTx(tx);
            setDuplicateTx(null);
            setFormNested(false);
            setModalOpen(true);
          }}
          onDelete={(tx) => setDeleteTx(tx)}
          onRowClick={(tx) => setDetailTx(tx)}
          hasMore={txQuery.hasNextPage}
          isLoadingMore={txQuery.isFetchingNextPage}
          onLoadMore={() => void txQuery.fetchNextPage()}
          error={txQuery.error}
          onRetry={() => txQuery.refetch()}
          columnFields={columnFields}
          selection={
            selecting
              ? {
                  selected: allFiltered
                    ? new Set(visibleTxs.map((tx) => tx.id).filter((id) => !exceptIds.has(id)))
                    : selectedIds,
                  onToggle: (id) => {
                    const toggle = (set: Set<string>) => {
                      const next = new Set(set);
                      if (next.has(id)) next.delete(id);
                      else next.add(id);
                      return next;
                    };
                    // Unticking under "todos los del filtro" excludes that one; it never
                    // narrows the selection to the rows that happen to be loaded.
                    if (allFiltered) setExceptIds(toggle(exceptIds));
                    else setSelectedIds(toggle(selectedIds));
                  },
                  onToggleAll: () => {
                    const loaded = visibleTxs.map((tx) => tx.id);
                    const allTicked = allFiltered
                      ? exceptIds.size === 0
                      : loaded.length > 0 && loaded.every((id) => selectedIds.has(id));
                    if (allTicked) clearSelection();
                    else if (allFiltered) setExceptIds(new Set());
                    else setSelectedIds(new Set(loaded));
                  },
                }
              : undefined
          }
        />
      )}

      {selecting ? (
        <BulkAssignBar
          fields={fields}
          fieldId={bulkFieldId}
          onFieldChange={(id) => {
            setPickedBulkField(id);
            clearSelection();
          }}
          selectedIds={[...selectedIds]}
          allFiltered={allFiltered}
          target={bulkTarget}
          count={selectionCount}
          totals={selectionTotals}
          filteredTotal={filteredTotal}
          onSelectAllFiltered={() => {
            setAllFiltered(true);
            setExceptIds(new Set());
          }}
          onDone={clearSelection}
          onCancel={stopSelecting}
        />
      ) : null}

      {/* Opened from the table or the "+ Nuevo movimiento" button: the detail
          panel isn't open, so this renders at the top level like any other
          overlay. Opened FROM the detail panel instead, it's rendered nested
          inside it (below) — same reasoning as `CardFormPanel` inside
          `AccountCreateModal`: a sibling Dialog reads a Radix dismiss on the
          new one as an outside click on the old one, so nesting is what lets
          the detail panel stay open underneath instead of closing first. */}
      {!formNested && createModal}
      <TemplateFormModal open={templateFormOpen} onOpenChange={setTemplateFormOpen} />

      <TransactionDetailModal
        transaction={detailTx}
        accounts={accounts}
        open={detailTx !== null}
        onOpenChange={(v) => !v && setDetailTx(null)}
        onEdit={(tx) => {
          setEditTx(tx);
          setDuplicateTx(null);
          setFormNested(true);
          setModalOpen(true);
        }}
        onDuplicate={(tx) => {
          setEditTx(null);
          setDuplicateTx(tx);
          setFormNested(true);
          setModalOpen(true);
        }}
        onDelete={(tx) => setDeleteTx(tx)}
        // The panel pages through the very set the table behind is showing.
        items={visibleTxs}
        total={summaryQuery.data?.total}
        hasNextPage={txQuery.hasNextPage}
        onLoadMore={() => void txQuery.fetchNextPage()}
        onNavigate={(tx) => setDetailTx(tx)}
        dateFiltered={Boolean(filters.from || filters.to)}
      >
        {formNested && createModal}
      </TransactionDetailModal>

      <TransactionDeleteConfirm
        transaction={deleteTx}
        accounts={accounts}
        loading={remove.isPending}
        onOpenChange={(v) => !v && setDeleteTx(null)}
        onConfirm={() => {
          if (!deleteTx) return;
          remove.mutate(deleteTx.id, {
            onSuccess: () => {
              toast.success(t("transactions.deleted"));
              setDeleteTx(null);
              if (detailTx?.id === deleteTx.id) setDetailTx(null);
            },
            onError: () => toast.error(t("errors.INTERNAL_ERROR")),
          });
        }}
      />
    </div>
  );
}
