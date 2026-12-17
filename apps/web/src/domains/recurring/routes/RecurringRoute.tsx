import { Plus } from "lucide-react";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import type { recurring } from "@finance/contracts";

import { useAccounts } from "../../accounts/hooks/useAccounts";
import { useAuth } from "../../auth/hooks/useAuth";
import { ApiRequestError } from "@finance/client";
import { useLastNonNull } from "../../../shared/lib/useLastNonNull";
import { Button } from "@finance/ui/src/shared/ui/button";
import { Segmented } from "../../../shared/ui/segmented";
import { TABLE_ROW_MIN_WIDTH, useElementWidth } from "../../../shared/lib/useElementWidth";
import { ConfirmModal } from "@finance/ui/src/shared/ui/overlay";
import { PageHeader } from "../../../shared/ui/page-header";
import { ErrorState } from "../../../shared/ui/states";
import { RecurringAutoGenerationStrip } from "../components/RecurringAutoGenerationStrip";
import { RecurringEmptyRow } from "../components/RecurringEmptyRow";
import { RecurringFilters } from "../components/RecurringFilters";
import { RecurringCalendar } from "../components/RecurringCalendar";
import { RecurringTable } from "../components/RecurringTable";
import { RecurringDeleteConfirm } from "../components/RecurringDeleteConfirm";
import { RecurringDetailPanel } from "../components/RecurringDetailPanel";
import {
  emptyRecurringForm,
  recurringFormFrom,
  RecurringFormPanel,
  type RecurringFormValue,
} from "../components/RecurringFormPanel";
import { RecurringShareList, SHARE_COLUMNS_MIN_WIDTH } from "../components/RecurringShareList";
import { RecurringPauseModal } from "../components/RecurringPauseModal";
import { RecurringSkeleton } from "../components/RecurringSkeleton";
import { RecurringTotalCard } from "../components/RecurringTotalCard";
import { useRecurring, useRecurringMutations } from "../hooks/useRecurring";
import { type FrequencyFilter, recurringMatches } from "../lib/recurringFilter";
import { monthShares, recurringByCurrency } from "../lib/recurringMetrics";
import { useLinkedSelection } from "../../../shared/lib/useLinkedSelection";

type RecurringView = "list" | "calendar";
const VIEW_KEY = "finance.recurring.view";

function readView(): RecurringView {
  try {
    return localStorage.getItem(VIEW_KEY) === "calendar" ? "calendar" : "list";
  } catch {
    return "list";
  }
}

const todayInput = () => new Date().toISOString().slice(0, 10);

/**
 * Recurrentes: total comprometido al mes (per currency), an automatic
 * generation strip, and the list: a table from the wide width, otherwise one
 * list ordered by weight in the month (bar + percentage per row), with
 * Pausados and Finalizados last. See `RecurringPauseModal` and
 * `RecurringDetailPanel` for the two known data-model gaps this redesign
 * works around: no persisted pause-effective-date (only `active`) and no
 * link from a series to the movements it would have generated.
 */
export function RecurringRoute() {
  const { t } = useTranslation();
  const { data, isLoading, isError, error, refetch } = useRecurring();
  const { data: accounts } = useAccounts();
  const { user } = useAuth();
  const preferredCurrency = user?.preferredCurrency ?? "CLP";
  const { create, update, remove } = useRecurringMutations();

  const [view, setViewState] = useState<RecurringView>(readView);
  const [contentRef, contentWidth] = useElementWidth();
  const wide = contentWidth !== null && contentWidth >= TABLE_ROW_MIN_WIDTH;
  function setView(next: RecurringView) {
    setViewState(next);
    try {
      localStorage.setItem(VIEW_KEY, next);
    } catch {
      /* a remembered preference only */
    }
  }
  // Search + periodicity, applied by every list layout (wide table and phone/tablet groups).
  const [query, setQuery] = useState("");
  const [frequency, setFrequency] = useState<FrequencyFilter>("ALL");
  const [selectedId, setSelectedId] = useLinkedSelection("recurring");
  const [form, setForm] = useState<{ mode: "create" | "edit"; id: string | null } | null>(null);
  const [formValue, setFormValue] = useState<RecurringFormValue>(() =>
    emptyRecurringForm(todayInput(), preferredCurrency),
  );
  // What the form looked like right after opening for edit — compared against
  // the live `formValue` so "sin guardar" only shows once something actually
  // changed, not for the mere fact of being in edit mode.
  const [formBaseline, setFormBaseline] = useState<RecurringFormValue | null>(null);
  const [confirmLeaveForm, setConfirmLeaveForm] = useState(false);
  const [pauseTarget, setPauseTarget] = useState<recurring.RecurringExpense | null>(null);
  const [pauseDate, setPauseDate] = useState(todayInput());
  const [deleteTarget, setDeleteTarget] = useState<recurring.RecurringExpense | null>(null);

  const list = useMemo(() => (isError ? [] : (data ?? [])), [data, isError]);
  const accountList = useMemo(() => accounts ?? [], [accounts]);
  // Retained through close so the form/pause overlays play their exit
  // animation instead of unmounting the instant their target clears.
  const retainedForm = useLastNonNull(form);
  const retainedPauseTarget = useLastNonNull(pauseTarget);
  const dirty =
    retainedForm?.mode === "edit" && JSON.stringify(formValue) !== JSON.stringify(formBaseline);

  const selected = list.find((r) => r.id === selectedId) ?? null;
  const activeCount = list.filter((r) => r.status === "ACTIVE").length;
  const matches = useMemo(() => recurringMatches(query, frequency), [query, frequency]);
  const pausedList = useMemo(
    () =>
      list
        .filter((r) => r.status === "PAUSED" && matches(r))
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    [list, matches],
  );
  // Ended series: kept for their history, listed apart, most recently ended first.
  const finishedList = useMemo(
    () =>
      list
        .filter((r) => r.status === "FINISHED" && matches(r))
        .sort((a, b) => (b.endDate ?? "").localeCompare(a.endDate ?? "")),
    [list, matches],
  );

  // The calendar and the totals look at every running series; only the list layouts filter.
  const activeList = useMemo(() => list.filter((r) => r.status === "ACTIVE"), [list]);
  const activeFiltered = useMemo(() => activeList.filter(matches), [activeList, matches]);
  const nothingMatches = activeFiltered.length + pausedList.length + finishedList.length === 0;

  // Weight of each running series in its month (whole list, so a search never changes it).
  const shares = useMemo(() => monthShares(list), [list]);

  const currencyGroups = useMemo(() => recurringByCurrency(list), [list]);

  const subtitle =
    !isLoading && !isError
      ? t("recurring.subtitle", { active: activeCount, paused: pausedList.length })
      : undefined;

  function openCreate() {
    // No account preselected — a recurring series isn't necessarily tied to
    // one (it's optional on the model), and it needs to start on "Sin cuenta
    // asociada" rather than picking one on the user's behalf.
    setFormValue(emptyRecurringForm(todayInput(), preferredCurrency));
    setFormBaseline(null);
    setForm({ mode: "create", id: null });
  }

  function openEdit(r: recurring.RecurringExpense) {
    const value = recurringFormFrom(r);
    setFormValue(value);
    setFormBaseline(value);
    setForm({ mode: "edit", id: r.id });
  }

  /** Dismissing the form panel: confirm first when there's something to lose. */
  function requestCloseForm() {
    if (dirty) setConfirmLeaveForm(true);
    else setForm(null);
  }

  function openPause(r: recurring.RecurringExpense) {
    setPauseDate(todayInput());
    setPauseTarget(r);
  }

  function confirmPause() {
    if (!pauseTarget) return;
    const resume = !pauseTarget.active;
    update.mutate(
      { id: pauseTarget.id, body: { active: resume } },
      {
        onSuccess: () => {
          toast.success(
            t(resume ? "recurring.pause.resumedToast" : "recurring.pause.pausedToast", {
              name: pauseTarget.label,
            }),
          );
          setPauseTarget(null);
        },
        onError: (err: unknown) => toast.error(errorMessage(err, t)),
      },
    );
  }

  function submitForm() {
    if (!form) return;
    const body = {
      label: formValue.label.trim(),
      amount: formValue.amount.trim(),
      currency: formValue.currency.trim().toUpperCase(),
      categoryId: formValue.categoryId || undefined,
      frequency: formValue.frequency,
      interval: formValue.interval,
      anchorDate: new Date(`${formValue.anchorDate}T00:00:00`).toISOString(),
      endDate: formValue.endDate
        ? new Date(`${formValue.endDate}T00:00:00`).toISOString()
        : undefined,
      bankAccountId: formValue.bankAccountId || undefined,
      cardId: formValue.cardId || undefined,
      active: formValue.active,
      notes: formValue.notes.trim() || undefined,
    };

    if (form.mode === "edit" && form.id) {
      update.mutate(
        // An edit sends `null` to CLEAR the category; a create just omits it.
        {
          id: form.id,
          // `null` also reopens a series whose end date was cleared.
          body: {
            ...body,
            categoryId: formValue.categoryId || null,
            endDate: body.endDate ?? null,
          },
        },
        {
          onSuccess: () => {
            toast.success(t("recurring.updated"));
            setForm(null);
          },
          onError: (err: unknown) => toast.error(errorMessage(err, t)),
        },
      );
      return;
    }

    create.mutate(body, {
      onSuccess: () => {
        toast.success(t("recurring.created"));
        setForm(null);
      },
      onError: (err: unknown) => toast.error(errorMessage(err, t)),
    });
  }

  function confirmDelete() {
    if (!deleteTarget) return;
    remove.mutate(deleteTarget.id, {
      onSuccess: () => {
        toast.success(t("recurring.deleted"));
        if (selectedId === deleteTarget.id) setSelectedId(null);
        setDeleteTarget(null);
      },
      onError: (err: unknown) => toast.error(errorMessage(err, t)),
    });
  }

  return (
    <div ref={contentRef} className="flex flex-col gap-6">
      <PageHeader
        help="recurring"
        title={t("recurring.title")}
        description={subtitle}
        actions={
          <>
            <Segmented<RecurringView>
              aria-label={t("recurring.view.label")}
              variant="neutral"
              value={view}
              onChange={setView}
              options={[
                { value: "list", label: t("recurring.view.list") },
                { value: "calendar", label: t("recurring.view.calendar") },
              ]}
              className="max-sm:hidden"
            />
            <Button variant="accent" onClick={openCreate}>
              <Plus className="h-4 w-4" aria-hidden />
              {t("recurring.new")}
            </Button>
          </>
        }
      />

      {isLoading && <RecurringSkeleton label={t("app.loading")} wide={wide} />}
      {!isLoading && isError && <ErrorState error={error} onRetry={() => refetch()} />}
      {!isLoading && !isError && list.length === 0 && (
        <>
          <RecurringAutoGenerationStrip />
          <div className="overflow-hidden rounded-[9.6px] border border-border bg-card shadow-[0_1px_2px_rgba(0,0,0,.28)]">
            <RecurringEmptyRow title={t("recurring.empty")} message={t("recurring.emptyHint")} />
          </div>
        </>
      )}

      {!isLoading && !isError && list.length > 0 && (
        <>
          <RecurringTotalCard groups={currencyGroups} />
          <RecurringAutoGenerationStrip />

          <Segmented<RecurringView>
            aria-label={t("recurring.view.label")}
            variant="neutral"
            value={view}
            onChange={setView}
            options={[
              { value: "list", label: t("recurring.view.list") },
              { value: "calendar", label: t("recurring.view.calendar") },
            ]}
            className="self-start sm:hidden"
          />

          {view === "list" ? (
            <RecurringFilters
              query={query}
              onQueryChange={setQuery}
              frequency={frequency}
              onFrequencyChange={setFrequency}
            />
          ) : null}

          {view === "calendar" ? (
            <RecurringCalendar
              active={activeList}
              accounts={accountList}
              onSelect={(r) => setSelectedId(r.id)}
            />
          ) : wide ? (
            <RecurringTable
              active={activeFiltered}
              paused={pausedList}
              finished={finishedList}
              accounts={accountList}
              onSelect={(r) => setSelectedId(r.id)}
              onTogglePause={openPause}
              onEdit={openEdit}
              onDelete={setDeleteTarget}
            />
          ) : null}

          {view === "list" && !wide && nothingMatches ? (
            <p className="rounded-[9.6px] border border-border bg-card px-4 py-8 text-center text-sm text-muted-foreground">
              {t("recurring.table.noMatch")}
            </p>
          ) : null}

          {view === "list" && !wide && !nothingMatches ? (
            <RecurringShareList
              active={activeFiltered}
              paused={pausedList}
              finished={finishedList}
              accounts={accountList}
              shares={shares}
              columns={contentWidth !== null && contentWidth >= SHARE_COLUMNS_MIN_WIDTH}
              onSelect={(r) => setSelectedId(r.id)}
              onTogglePause={openPause}
              onEdit={openEdit}
              onDelete={setDeleteTarget}
            />
          ) : null}
        </>
      )}

      <RecurringDetailPanel
        r={selected}
        accounts={accountList}
        onOpenChange={(open) => {
          if (!open) setSelectedId(null);
        }}
        onTogglePause={() => selected && openPause(selected)}
        onEdit={() => selected && openEdit(selected)}
        onDelete={() => selected && setDeleteTarget(selected)}
      />

      <RecurringFormPanel
        open={form !== null}
        onOpenChange={(open) => {
          if (!open) requestCloseForm();
        }}
        mode={retainedForm?.mode ?? "create"}
        value={formValue}
        onChange={(patch) => setFormValue((v) => ({ ...v, ...patch }))}
        accounts={accountList}
        onSubmit={submitForm}
        submitting={create.isPending || update.isPending}
        dirty={dirty}
      />

      <ConfirmModal
        open={confirmLeaveForm}
        onOpenChange={(v) => !v && setConfirmLeaveForm(false)}
        title={t("recurring.form.leaveConfirm")}
        description={t("recurring.form.leaveConfirmDescription")}
        confirmLabel={t("recurring.form.leaveDiscard")}
        onConfirm={() => {
          setConfirmLeaveForm(false);
          setForm(null);
        }}
      />

      <RecurringPauseModal
        open={pauseTarget !== null}
        onOpenChange={(open) => {
          if (!open) setPauseTarget(null);
        }}
        name={retainedPauseTarget?.label ?? ""}
        resume={retainedPauseTarget ? !retainedPauseTarget.active : false}
        date={pauseDate}
        onDateChange={setPauseDate}
        onConfirm={confirmPause}
        submitting={update.isPending}
      />

      <RecurringDeleteConfirm
        recurringExpense={deleteTarget}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        onConfirm={confirmDelete}
        loading={remove.isPending}
      />
    </div>
  );
}

function errorMessage(error: unknown, t: (key: string) => string): string {
  return error instanceof ApiRequestError ? t(`errors.${error.code}`) : t("errors.INTERNAL_ERROR");
}
