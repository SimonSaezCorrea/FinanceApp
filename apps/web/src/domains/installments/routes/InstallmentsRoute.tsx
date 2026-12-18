import type { installments } from "@finance/contracts";
import { CalendarDays, Plus } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import { useAccounts, useCreditStatements } from "../../accounts/hooks/useAccounts";
import { ApiRequestError } from "@finance/client";
import { cn } from "@finance/ui/src/shared/lib/cn";
import { TABLE_ROW_MIN_WIDTH, useElementWidth } from "../../../shared/lib/useElementWidth";
import { useLastNonNull } from "../../../shared/lib/useLastNonNull";
import { Button } from "@finance/ui/src/shared/ui/button";
import { ConfirmModal } from "@finance/ui/src/shared/ui/overlay";
import { PageHeader } from "../../../shared/ui/page-header";
import { Skeleton } from "../../../shared/ui/skeleton";
import { Segmented } from "../../../shared/ui/segmented";
import { DeletePlanConfirm } from "../components/DeletePlanConfirm";
import { InstallmentDetailPanel } from "../components/InstallmentDetailPanel";
import {
  InstallmentFormPanel,
  emptyInstallmentForm,
  installmentFormFrom,
  type InstallmentFormValue,
} from "../components/InstallmentFormPanel";
import { InstallmentKpiStrip } from "../components/InstallmentKpiStrip";
import { InstallmentPlanList } from "../components/InstallmentPlanList";
import { InstallmentPlanTable } from "../components/InstallmentPlanTable";
import { InstallmentsSkeleton } from "../components/InstallmentsSkeleton";
import {
  PayInstallmentPanel,
  initialPayValue,
  toPayBody,
  type PayInstallmentFormValue,
} from "../components/PayInstallmentPanel";
import { useIdempotencyKey } from "../../../shared/hooks/useIdempotencyKey";
import { useInstallmentMutations } from "../hooks/useInstallmentMutations";
import { useInstallments } from "../hooks/useInstallments";
import type { PlanFilter } from "../lib/installmentMetrics";
import { visiblePlans } from "../lib/installmentMetrics";
import { useLinkedSelection } from "../../../shared/lib/useLinkedSelection";

const todayInput = () => new Date().toISOString().slice(0, 10);

export function InstallmentsRoute() {
  const { t } = useTranslation();
  const { data, isLoading, isError, error, refetch } = useInstallments();
  const { data: accounts } = useAccounts();
  const { create, update, remove, pay, unpay } = useInstallmentMutations();
  // One key per attempt (specs/015): stable across retries of the same submit,
  // renewed when a new form/panel opens or after a success.
  const createKey = useIdempotencyKey();
  const payKey = useIdempotencyKey();

  const [form, setForm] = useState<{ mode: "create" | "edit"; planId: string | null } | null>(null);
  // Retained through the close so the panel can play its exit animation
  // instead of vanishing (and its mode/title flipping back to "create")
  // the instant `form` clears.
  const retainedForm = useLastNonNull(form);
  const [formValue, setFormValue] = useState<InstallmentFormValue>(() =>
    emptyInstallmentForm(todayInput()),
  );
  // What the form looked like right after opening for edit — compared against
  // the live `formValue` so "sin guardar" only shows once something actually
  // changed, not for the mere fact of being in edit mode.
  const [formBaseline, setFormBaseline] = useState<InstallmentFormValue | null>(null);
  const dirty =
    retainedForm?.mode === "edit" && JSON.stringify(formValue) !== JSON.stringify(formBaseline);
  const [confirmLeaveForm, setConfirmLeaveForm] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useLinkedSelection("plan");
  const [paying, setPaying] = useState<{ planId: string; sequence: number } | null>(null);
  // Never reset to null on close (only re-set by `openPay`): the panel retains
  // it internally to play its exit animation instead of vanishing when
  // `paying` clears.
  const [payValue, setPayValue] = useState<PayInstallmentFormValue>(() => ({
    fromAccountId: "",
    amount: "",
    chargedAmount: "",
    date: todayInput(),
  }));
  const [statusFilter, setStatusFilter] = useState<PlanFilter>("all");
  const [withinWindow, setWithinWindow] = useState(false);

  /** The row that opened the panel, so closing gives it its focus back (FR-011a). */
  const returnFocusRef = useRef<HTMLElement | null>(null);

  const [listRef, listWidth] = useElementWidth();
  // Until measured, assume narrow: the stacked list is correct at ANY width, the
  // table is not.
  const showTable = listWidth !== null && listWidth >= TABLE_ROW_MIN_WIDTH;

  // `data` is whatever the query last fetched SUCCESSFULLY — react-query keeps
  // it around across a failed refetch, so a connection drop after the list
  // already loaded once would otherwise show real KPI figures right next to
  // "se nos cortó la conexión". Treat it as empty whenever the CURRENT state
  // is an error, stale cache or not.
  const plans = useMemo(() => (isError ? [] : (data ?? [])), [data, isError]);
  const accountList = useMemo(() => accounts ?? [], [accounts]);
  // The plan being edited, if any — read from the live list (not a copy taken
  // when the form opened) so `scheduleFrozen` reflects reality even if paying
  // an instalment elsewhere locks it while this form is still open.
  const editingPlan =
    retainedForm?.mode === "edit"
      ? (plans.find((p) => p.id === retainedForm.planId) ?? null)
      : null;
  // Once anything is real history — a paid instalment or a billed one — the
  // schedule (total/count/start date) can no longer be regenerated (FR-006b).
  const scheduleFrozen = (editingPlan?.paidCount ?? 0) > 0 || (editingPlan?.billedCount ?? 0) > 0;
  const visible = useMemo(
    () => visiblePlans(plans, statusFilter, withinWindow),
    [plans, statusFilter, withinWindow],
  );

  // Read from the live list, never held in state: after paying, the panel must show
  // the plan as it now IS (FR-014a), and a copy taken when it opened would not.
  const selectedPlan = plans.find((p) => p.id === selectedId) ?? null;
  const payingPlan = paying ? (plans.find((p) => p.id === paying.planId) ?? null) : null;
  const payingPayment = payingPlan?.payments.find((p) => p.sequence === paying?.sequence) ?? null;
  const deletingPlan = plans.find((p) => p.id === deleteId) ?? null;

  /** "Banco de Chile · Visa — 3375" per card id, for the table's Tarjeta column. */
  const cardLabels = useMemo(() => {
    const labels = new Map<string, string>();
    for (const account of accountList) {
      for (const card of account.cards ?? []) {
        labels.set(card.id, `${card.name} — ${card.last4}`);
      }
    }
    return labels;
  }, [accountList]);

  /** The account each card belongs to — for the credit-card plan's billing link
   * (FR-020/FR-023a) and its "ver facturación" statement lookup. */
  const cardAccountIds = useMemo(() => {
    const ids = new Map<string, string>();
    for (const account of accountList) {
      for (const card of account.cards ?? []) {
        ids.set(card.id, account.id);
      }
    }
    return ids;
  }, [accountList]);

  const selectedAccountId = selectedPlan?.cardId
    ? (cardAccountIds.get(selectedPlan.cardId) ?? null)
    : null;
  // Only fetched for whichever plan's panel is open — `useCreditStatements` is a
  // no-op without an id (spec 014, FR-020: needed to tell a fully-paid instalment
  // apart from one whose period settled with a shortfall).
  const { data: selectedPlanStatements } = useCreditStatements(selectedAccountId ?? "");
  const partiallyPaidStatementIds = useMemo(
    () =>
      new Set(
        (selectedPlanStatements ?? [])
          .filter((s) => s.status === "PARTIALLY_PAID")
          .map((s) => s.id),
      ),
    [selectedPlanStatements],
  );

  const statusOptions: { value: PlanFilter; label: string }[] = [
    { value: "all", label: t("installments.filters.all") },
    { value: "unpaid", label: t("installments.filters.upcoming") },
    { value: "paid", label: t("installments.filters.paid") },
  ];

  function openCreate() {
    setFormValue(emptyInstallmentForm(todayInput()));
    setFormBaseline(null);
    createKey.reset();
    setForm({ mode: "create", planId: null });
  }

  function openEdit(plan: installments.InstallmentPlan) {
    const value = installmentFormFrom(plan);
    setFormValue(value);
    setFormBaseline(value);
    setForm({ mode: "edit", planId: plan.id });
  }

  /** Dismissing the form panel: confirm first when there's something to lose. */
  function requestCloseForm() {
    if (dirty) setConfirmLeaveForm(true);
    else setForm(null);
  }

  function selectPlan(id: string | null) {
    returnFocusRef.current = document.activeElement as HTMLElement | null;
    setSelectedId(id);
  }

  function closeDetail() {
    setSelectedId(null);
    // The list keeps its order, its width and its scroll (FR-012) because nothing
    // about it changed; what has to be restored is where the keyboard was.
    returnFocusRef.current?.focus?.();
  }

  function openPay(planId: string, sequence: number) {
    const plan = plans.find((p) => p.id === planId);
    const payment = plan?.payments.find((p) => p.sequence === sequence);
    if (!plan || !payment) return;
    setPayValue(initialPayValue(plan, payment, todayInput(), accountList));
    payKey.reset();
    setPaying({ planId, sequence });
  }

  function confirmPay() {
    if (!paying || !payingPlan) return;
    const account = accountList.find((a) => a.id === payValue.fromAccountId) ?? null;
    pay.mutate(
      {
        planId: paying.planId,
        sequence: paying.sequence,
        body: toPayBody(payValue, payingPlan, account),
        idempotencyKey: payKey.current(),
      },
      {
        onSuccess: () => {
          payKey.reset();
          toast.success(t("installments.paid"));
          setPaying(null);
        },
        onError: (error: unknown) => toast.error(errorMessage(error, t)),
      },
    );
  }

  function handleUnpay(planId: string, sequence: number) {
    unpay.mutate(
      { planId, sequence },
      {
        onSuccess: () => toast.success(t("installments.unpaid")),
        onError: (error: unknown) => toast.error(errorMessage(error, t)),
      },
    );
  }

  function submitForm() {
    if (!form) return;
    const common = {
      title: formValue.title.trim(),
      currency: formValue.currency.trim().toUpperCase(),
      frequency: formValue.frequency,
      frequencyInterval: formValue.frequencyInterval,
      cardId: formValue.cardId || null,
      categoryId: formValue.categoryId || null,
      paymentAccountId: formValue.paymentAccountId || null,
      notes: formValue.notes.trim() || null,
    };

    if (form.mode === "edit" && form.planId) {
      update.mutate(
        {
          id: form.planId,
          body: scheduleFrozen
            ? common
            : {
                ...common,
                totalPrincipal: formValue.totalPrincipal.trim(),
                installmentCount: formValue.installmentCount,
                startDate: new Date(formValue.startDate).toISOString(),
              },
        },
        {
          onSuccess: () => {
            toast.success(t("installments.updated"));
            setForm(null);
          },
          onError: (error: unknown) => toast.error(errorMessage(error, t)),
        },
      );
      return;
    }

    create.mutate(
      {
        body: {
          ...common,
          totalPrincipal: formValue.totalPrincipal.trim(),
          installmentCount: formValue.installmentCount,
          startDate: new Date(formValue.startDate).toISOString(),
          aprPerPeriod: formValue.aprPerPeriod.trim() || undefined,
          notes: formValue.notes.trim() || undefined,
        },
        idempotencyKey: createKey.current(),
      },
      {
        onSuccess: () => {
          createKey.reset();
          toast.success(t("installments.created"));
          setForm(null);
        },
        onError: (error: unknown) => toast.error(errorMessage(error, t)),
      },
    );
  }

  function confirmDelete() {
    if (!deleteId) return;
    remove.mutate(deleteId, {
      onSuccess: () => {
        toast.success(t("installments.deleted"));
        setDeleteId(null);
        if (selectedId === deleteId) setSelectedId(null);
      },
      onError: (error: unknown) => toast.error(errorMessage(error, t)),
    });
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        help="installments"
        title={t("installments.title")}
        description={
          // Reserved while loading, so the count landing late doesn't push the page down.
          isLoading ? (
            <Skeleton className="mt-1.5 h-[13px] w-40" />
          ) : !isError ? (
            t("installments.subtitleCount", { count: plans.length })
          ) : undefined
        }
        actions={
          <Button variant="accent" onClick={openCreate}>
            <Plus className="h-4 w-4" aria-hidden />
            {t("installments.new")}
          </Button>
        }
      />

      {isLoading && <InstallmentsSkeleton label={t("app.loading")} />}

      {/* The KPI strip, filters and table/list stay on screen regardless of
          whether there's anything in them, load failed included — same as
          Movimientos, whose own summary card and table header never
          disappear either; only the table's OWN body says what happened
          (`PlanEmptyRow`/`ErrorState inline`, below). */}
      {!isLoading && (
        <>
          <InstallmentKpiStrip plans={plans} onOpenPlan={selectPlan} />

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <Segmented value={statusFilter} onChange={setStatusFilter} options={statusOptions} />
              <button
                type="button"
                onClick={() => setWithinWindow((v) => !v)}
                aria-pressed={withinWindow}
                className={cn(
                  "inline-flex items-center gap-2 rounded-md border px-3 py-1.5 text-sm transition-colors",
                  withinWindow
                    ? "border-primary bg-primary/10 text-primary"
                    : "border-input bg-card text-muted-foreground hover:bg-muted",
                )}
              >
                <CalendarDays className="h-4 w-4" aria-hidden />
                {t("installments.filters.next3months")}
              </button>
            </div>
            <span className="text-sm text-muted-foreground">
              {t("installments.visibleCount", { count: visible.length })}
            </span>
          </div>

          <div ref={listRef}>
            {showTable ? (
              <InstallmentPlanTable
                plans={visible}
                cardLabels={cardLabels}
                selectedId={selectedId}
                onSelect={selectPlan}
                onEdit={openEdit}
                onDelete={setDeleteId}
                onPay={openPay}
                emptyTitle={
                  plans.length === 0 ? t("installments.empty") : t("installments.noneMatchFilters")
                }
                emptyMessage={plans.length === 0 ? t("installments.emptyHint") : undefined}
                error={error}
                onRetry={() => refetch()}
              />
            ) : (
              <InstallmentPlanList
                plans={visible}
                selectedId={selectedId}
                onSelect={selectPlan}
                onEdit={openEdit}
                onDelete={setDeleteId}
                emptyTitle={
                  plans.length === 0 ? t("installments.empty") : t("installments.noneMatchFilters")
                }
                emptyMessage={plans.length === 0 ? t("installments.emptyHint") : undefined}
                error={error}
                onRetry={() => refetch()}
              />
            )}
          </div>
        </>
      )}

      <InstallmentDetailPanel
        plan={selectedPlan}
        cardLabel={selectedPlan?.cardId ? (cardLabels.get(selectedPlan.cardId) ?? null) : null}
        accountId={selectedAccountId}
        partiallyPaidStatementIds={partiallyPaidStatementIds}
        onOpenChange={(open) => {
          if (!open) closeDetail();
        }}
        onPay={(sequence) => selectedPlan && openPay(selectedPlan.id, sequence)}
        onUnpay={(sequence) => selectedPlan && handleUnpay(selectedPlan.id, sequence)}
        onEdit={() => selectedPlan && openEdit(selectedPlan)}
        onDelete={() => selectedPlan && setDeleteId(selectedPlan.id)}
        busySequence={pay.isPending || unpay.isPending ? (paying?.sequence ?? -1) : null}
      />

      <PayInstallmentPanel
        onOpenChange={(open) => {
          if (!open) setPaying(null);
        }}
        plan={payingPlan}
        payment={payingPayment}
        accounts={accountList}
        value={payValue}
        onChange={(patch) => setPayValue((v) => ({ ...v, ...patch }))}
        onSubmit={confirmPay}
        submitting={pay.isPending}
      />

      <InstallmentFormPanel
        open={form !== null}
        onOpenChange={(open) => {
          if (!open) requestCloseForm();
        }}
        mode={retainedForm?.mode ?? "create"}
        value={formValue}
        onChange={(patch) => setFormValue((v) => ({ ...v, ...patch }))}
        accounts={accountList}
        cardFrozen={
          retainedForm?.mode === "edit" &&
          (plans.find((p) => p.id === retainedForm.planId)?.billedCount ?? 0) > 0
        }
        scheduleFrozen={retainedForm?.mode === "edit" && scheduleFrozen}
        onSubmit={submitForm}
        submitting={create.isPending || update.isPending}
        dirty={dirty}
      />

      <ConfirmModal
        open={confirmLeaveForm}
        onOpenChange={(v) => !v && setConfirmLeaveForm(false)}
        title={t("installments.form.leaveConfirm")}
        description={t("installments.form.leaveConfirmDescription")}
        confirmLabel={t("installments.form.leaveDiscard")}
        onConfirm={() => {
          setConfirmLeaveForm(false);
          setForm(null);
        }}
      />

      <DeletePlanConfirm
        plan={deletingPlan}
        accounts={accountList}
        onOpenChange={(open) => {
          if (!open) setDeleteId(null);
        }}
        onConfirm={confirmDelete}
        loading={remove.isPending}
      />
    </div>
  );
}

/** The API's language-agnostic code, translated; anything else is the generic one. */
function errorMessage(error: unknown, t: (key: string) => string): string {
  return error instanceof ApiRequestError ? t(`errors.${error.code}`) : t("errors.INTERNAL_ERROR");
}
