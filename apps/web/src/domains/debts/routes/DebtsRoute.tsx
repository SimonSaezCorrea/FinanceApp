import { Plus } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import type { debts } from "@finance/contracts";
import { formatMoney } from "@finance/money";

import { useAccounts } from "../../accounts/hooks/useAccounts";
import { useAuth } from "../../auth/hooks/useAuth";
import { ApiRequestError } from "@finance/client";
import { useLastNonNull } from "../../../shared/lib/useLastNonNull";
import { TABLE_ROW_MIN_WIDTH, useElementWidth } from "../../../shared/lib/useElementWidth";
import { Button } from "@finance/ui/src/shared/ui/button";
import { ConfirmModal } from "@finance/ui/src/shared/ui/overlay";
import { PageHeader } from "../../../shared/ui/page-header";
import { Segmented } from "../../../shared/ui/segmented";
import { ErrorState } from "../../../shared/ui/states";
import { DebtDeleteConfirm } from "../components/DebtDeleteConfirm";
import { DebtDetailPanel } from "../components/DebtDetailPanel";
import {
  DebtFormPanel,
  debtFormFrom,
  emptyDebtForm,
  movementAccount,
  type DebtFormValue,
} from "../components/DebtFormPanel";
import { DebtKpiStrip } from "../components/DebtKpiStrip";
import { DebtList } from "../components/DebtList";
import { DebtPayPanel } from "../components/DebtPayPanel";
import { DebtTable } from "../components/DebtTable";
import { DebtsSkeleton } from "../components/DebtsSkeleton";
import { useDebtMutations } from "../hooks/useDebtMutations";
import { useDebts } from "../hooks/useDebts";
import { useIdempotencyKey } from "../../../shared/hooks/useIdempotencyKey";
import { amountToInput } from "../../../shared/lib/amountInput";
import { localDateInput, startOfLocalDay } from "../lib/debtDates";
import {
  calcRemaining,
  isOpen,
  isOverdue,
  nextPaymentAmount,
  uniquePeopleCount,
} from "../lib/debtMetrics";
import { useLinkedSelection } from "../../../shared/lib/useLinkedSelection";

type DebtDirFilter = "ALL" | "OWED_TO_YOU" | "YOU_OWE" | "OVERDUE";
type StatusFilter = "active" | "settled" | "writtenOff" | "all";

const todayInput = () => localDateInput(new Date());

export function DebtsRoute() {
  const { t, i18n } = useTranslation();
  const { data, isLoading, isError, error, refetch } = useDebts();
  const { data: accounts } = useAccounts();
  const { user } = useAuth();
  const preferredCurrency = user?.preferredCurrency ?? "CLP";
  const { create, update, unsettle, registerPayment, undoPayment, writeOff, reinstate, remove } =
    useDebtMutations();

  const createKey = useIdempotencyKey();

  const [debtDir, setDebtDir] = useState<DebtDirFilter>("ALL");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("active");
  const [selectedId, setSelectedId] = useLinkedSelection("debt");
  const [form, setForm] = useState<{ mode: "create" | "edit"; debtId: string | null } | null>(null);
  // Retained through the close so the panel can play its exit animation
  // instead of vanishing the instant `form` clears — `mode`/`title` would
  // otherwise flip back to "create" mid-animation.
  const retainedForm = useLastNonNull(form);
  const [formValue, setFormValue] = useState<DebtFormValue>(() =>
    emptyDebtForm(todayInput(), preferredCurrency),
  );
  // What the form looked like right after opening for edit — compared against
  // the live `formValue` so "sin guardar" only shows once something actually
  // changed, not for the mere fact of being in edit mode.
  const [formBaseline, setFormBaseline] = useState<DebtFormValue | null>(null);
  const dirty =
    retainedForm?.mode === "edit" && JSON.stringify(formValue) !== JSON.stringify(formBaseline);
  const [confirmLeaveForm, setConfirmLeaveForm] = useState(false);
  const [payingId, setPayingId] = useState<string | null>(null);
  // Which account settle/register-payment moves the real money on/from — sent
  // as the mutation's own `accountId` body field (see `useDebtMutations`).
  const [payAccountId, setPayAccountId] = useState("");
  // What actually arrived/left — editable, prefilled with the instalment's rest.
  const [payAmount, setPayAmount] = useState("");
  const [payPaidAt, setPayPaidAt] = useState(todayInput);
  const [writeOffId, setWriteOffId] = useState<string | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const returnFocusRef = useRef<HTMLElement | null>(null);
  const [containerRef, containerWidth] = useElementWidth();
  // Consistent with Movimientos/Cuotas/Facturación's own unified table↔list
  // breakpoint (`TABLE_ROW_MIN_WIDTH`, measured on the table's own container —
  // see `shared/lib/useElementWidth.ts`), rather than the handoff's literal
  // "≥1280px de viewport" note: this repo standardized every such table on ONE
  // shared, container-measured threshold on 2026-08-24 specifically so these
  // breakpoints can't drift into three different shapes again. Below that
  // width, `DebtList` renders instead — same decision procedure, different
  // number domain.
  const showTable = containerWidth !== null && containerWidth >= TABLE_ROW_MIN_WIDTH;

  // react-query keeps the last successful `data` across a failed refetch — treat
  // it as empty whenever the CURRENT state is an error, same guard the other
  // redesigned views use.
  const list = useMemo(() => (isError ? [] : (data ?? [])), [data, isError]);
  const activeDebts = useMemo(() => list.filter(isOpen), [list]);
  const accountList = useMemo(() => accounts ?? [], [accounts]);

  const filtered = useMemo(() => {
    const now = new Date();
    return list
      .filter((d) => {
        if (debtDir === "OVERDUE") return isOverdue(d, now);
        if (debtDir === "ALL") return true;
        return d.direction === debtDir;
      })
      .filter((d) => {
        if (statusFilter === "active") return isOpen(d);
        if (statusFilter === "settled") return d.settledAt !== null;
        if (statusFilter === "writtenOff") return d.writtenOffAt !== null;
        return true;
      })
      .sort((a, b) => {
        if (a.dueAt && b.dueAt) return new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime();
        if (a.dueAt) return -1;
        if (b.dueAt) return 1;
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      });
  }, [list, debtDir, statusFilter]);

  const selectedDebt = list.find((d) => d.id === selectedId) ?? null;
  const payingDebt = list.find((d) => d.id === payingId) ?? null;
  const deletingDebt = list.find((d) => d.id === deleteId) ?? null;
  const writingOffDebt = list.find((d) => d.id === writeOffId) ?? null;

  const debtDirOptions: { value: DebtDirFilter; label: string }[] = [
    { value: "ALL", label: t("debts.filters.all") },
    { value: "OWED_TO_YOU", label: t("debts.direction.OWED_TO_YOU") },
    { value: "YOU_OWE", label: t("debts.direction.YOU_OWE") },
    { value: "OVERDUE", label: t("debts.filters.overdue") },
  ];

  function selectDebt(id: string | null) {
    returnFocusRef.current = document.activeElement as HTMLElement | null;
    setSelectedId(id);
  }

  function closeDetail() {
    setSelectedId(null);
    returnFocusRef.current?.focus?.();
  }

  function openCreate() {
    const defaultAccountId =
      accountList.find((a) => a.currency === preferredCurrency)?.id ?? accountList[0]?.id ?? "";
    setFormValue(emptyDebtForm(todayInput(), preferredCurrency, defaultAccountId));
    setFormBaseline(null);
    createKey.reset();
    setForm({ mode: "create", debtId: null });
  }

  function openEdit(debt: debts.Debt) {
    const value = debtFormFrom(debt, todayInput());
    setFormValue(value);
    setFormBaseline(value);
    setForm({ mode: "edit", debtId: debt.id });
  }

  /** Dismissing the form panel: confirm first when there's something to lose. */
  function requestCloseForm() {
    if (dirty) setConfirmLeaveForm(true);
    else setForm(null);
  }

  function openPay(debt: debts.Debt) {
    // Only an account that could actually settle this debt (same currency,
    // never CREDIT_CARD — see `DebtPayPanel`'s own filter) counts as a valid
    // default, `paymentAccountId` included: a stale/mismatched suggestion is
    // no better than none.
    const eligible = accountList.filter(
      (a) => a.currency === debt.currency && a.type !== "CREDIT_CARD",
    );
    setPayAccountId(
      (debt.paymentAccountId && eligible.some((a) => a.id === debt.paymentAccountId)
        ? debt.paymentAccountId
        : null) ??
        eligible[0]?.id ??
        "",
    );
    const suggested = nextPaymentAmount(debt);
    setPayAmount(amountToInput(suggested === "0.0000" ? calcRemaining(debt) : suggested));
    setPayPaidAt(todayInput());
    setPayingId(debt.id);
  }

  function confirmPay() {
    if (!payingDebt || !payAccountId || !payAmount) return;
    // Always `register-payment` with the amount typed: it settles the debt by
    // itself when that amount covers everything pending.
    const settles = Number(payAmount) >= Number(calcRemaining(payingDebt));
    registerPayment.mutate(
      {
        id: payingDebt.id,
        idempotencyKey: crypto.randomUUID(),
        body: {
          accountId: payAccountId,
          amount: payAmount,
          // Today means "now"; another day is that day (the movement and the debt are dated by it).
          ...(payPaidAt && payPaidAt !== todayInput()
            ? { paidAt: startOfLocalDay(payPaidAt) }
            : {}),
        },
      },
      {
        onSuccess: () => {
          toast.success(t(settles ? "debts.pay.settledToast" : "debts.pay.registeredToast"));
          setPayingId(null);
        },
        onError: (err: unknown) => toast.error(errorMessage(err, t)),
      },
    );
  }

  function confirmWriteOff() {
    if (!writeOffId) return;
    writeOff.mutate(writeOffId, {
      onSuccess: () => {
        toast.success(t("debts.writeOff.done"));
        setWriteOffId(null);
      },
      onError: (err: unknown) => toast.error(errorMessage(err, t)),
    });
  }

  function handleReinstate(id: string) {
    reinstate.mutate(id, {
      onSuccess: () => toast.success(t("debts.writeOff.reinstated")),
      onError: (err: unknown) => toast.error(errorMessage(err, t)),
    });
  }

  function handleUnsettle(id: string) {
    unsettle.mutate(
      { id, idempotencyKey: crypto.randomUUID() },
      {
        onSuccess: () => toast.success(t("debts.updated")),
        onError: (err: unknown) => toast.error(errorMessage(err, t)),
      },
    );
  }

  function handleUndoPayment(id: string) {
    undoPayment.mutate(
      { id, idempotencyKey: crypto.randomUUID() },
      {
        onSuccess: () => toast.success(t("debts.card.undoPayment")),
        onError: (err: unknown) => toast.error(errorMessage(err, t)),
      },
    );
  }

  function submitForm() {
    if (!form) return;
    const body = {
      direction: formValue.direction,
      counterparty: formValue.counterparty.trim(),
      principal: formValue.amount.trim(),
      currency: formValue.currency.trim().toUpperCase(),
      openedAt: startOfLocalDay(formValue.openedAt || todayInput()),
      // Optional: empty = no due date (sent as null on an edit, so clearing it sticks).
      dueAt: formValue.dueAt
        ? new Date(`${formValue.dueAt}T00:00:00`).toISOString()
        : form.mode === "edit"
          ? null
          : undefined,
      totalInstallments: formValue.totalInstallments,
      frequency: formValue.frequency,
      frequencyInterval: formValue.frequencyInterval,
      title: formValue.title.trim() || undefined,
      notes: formValue.notes.trim() || undefined,
      paymentAccountId: formValue.paymentAccountId || null,
    };

    if (form.mode === "edit" && form.debtId) {
      update.mutate(
        { id: form.debtId, body },
        {
          onSuccess: () => {
            toast.success(t("debts.updated"));
            setForm(null);
          },
          onError: (err: unknown) => toast.error(errorMessage(err, t)),
        },
      );
      return;
    }

    const movementAccountId = formValue.recordMovement
      ? movementAccount(formValue, accountList)?.id
      : undefined;
    create.mutate(
      {
        idempotencyKey: createKey.current(),
        body: {
          ...body,
          dueAt: body.dueAt ?? undefined,
          ...(movementAccountId ? { movementAccountId } : {}),
        },
      },
      {
        onSuccess: () => {
          createKey.reset();
          toast.success(t(movementAccountId ? "debts.createdWithMovement" : "debts.created"));
          setForm(null);
        },
        onError: (err: unknown) => toast.error(errorMessage(err, t)),
      },
    );
  }

  function confirmDelete() {
    if (!deleteId) return;
    remove.mutate(deleteId, {
      onSuccess: () => {
        toast.success(t("debts.deleted"));
        setDeleteId(null);
        if (selectedId === deleteId) setSelectedId(null);
      },
      onError: (err: unknown) => toast.error(errorMessage(err, t)),
    });
  }

  const subtitle =
    !isLoading && !isError
      ? t("debts.subtitle", {
          count: activeDebts.length,
          people: uniquePeopleCount(activeDebts),
        })
      : undefined;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        help="debts"
        title={t("debts.title")}
        description={subtitle}
        actions={
          <Button variant="accent" onClick={openCreate}>
            <Plus className="h-4 w-4" aria-hidden />
            {t("debts.new")}
          </Button>
        }
      />

      {isLoading && <DebtsSkeleton label={t("app.loading")} />}
      {!isLoading && isError && <ErrorState error={error} onRetry={() => refetch()} />}

      {!isLoading && !isError && (
        <>
          <DebtKpiStrip debts={activeDebts} onShowOverdue={() => setDebtDir("OVERDUE")} />

          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            {/* On a phone the switch takes the whole row (a 40px target per option) and the
                status select and the sort note share the one under it. */}
            <Segmented
              value={debtDir}
              onChange={setDebtDir}
              options={debtDirOptions}
              className="w-full sm:w-auto max-sm:[&>button]:min-h-10"
            />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
              aria-label={t("debts.filters.statusLabel")}
              className="min-h-11 rounded-[7.6px] border bg-card px-3 py-1.5 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring sm:min-h-0"
            >
              <option value="active">{t("debts.filters.active")}</option>
              <option value="settled">{t("debts.filters.settled")}</option>
              <option value="writtenOff">{t("debts.filters.writtenOff")}</option>
              <option value="all">{t("debts.filters.allStatus")}</option>
            </select>
            <span className="ml-auto text-sm text-muted-foreground">
              {t("debts.filters.sortByDue")}
            </span>
          </div>

          <div ref={containerRef}>
            {showTable ? (
              <DebtTable
                debts={filtered}
                onSelect={selectDebt}
                onEdit={openEdit}
                onDelete={setDeleteId}
                onPay={openPay}
                emptyTitle={t("debts.empty")}
                emptyMessage={t("debts.emptyHint")}
                error={error}
                onRetry={() => refetch()}
              />
            ) : (
              <DebtList
                debts={filtered}
                onSelect={selectDebt}
                onEdit={openEdit}
                onDelete={setDeleteId}
                emptyTitle={t("debts.empty")}
                emptyMessage={t("debts.emptyHint")}
                error={error}
                onRetry={() => refetch()}
              />
            )}
          </div>
        </>
      )}

      <DebtDetailPanel
        debt={selectedDebt}
        accounts={accountList}
        onOpenChange={(open) => {
          if (!open) closeDetail();
        }}
        onPay={() => selectedDebt && openPay(selectedDebt)}
        onEdit={() => selectedDebt && openEdit(selectedDebt)}
        onDelete={() => selectedDebt && setDeleteId(selectedDebt.id)}
        onUnsettle={() => selectedDebt && handleUnsettle(selectedDebt.id)}
        onUndoPayment={() => selectedDebt && handleUndoPayment(selectedDebt.id)}
        onWriteOff={() => selectedDebt && setWriteOffId(selectedDebt.id)}
        onReinstate={() => selectedDebt && handleReinstate(selectedDebt.id)}
        reinstatePending={reinstate.isPending}
        unsettlePending={unsettle.isPending}
        undoPaymentPending={undoPayment.isPending}
      />

      <DebtPayPanel
        debt={payingDebt}
        accounts={accountList}
        payAccountId={payAccountId}
        onPayAccountChange={setPayAccountId}
        amount={payAmount}
        onAmountChange={setPayAmount}
        paidAt={payPaidAt}
        onPaidAtChange={setPayPaidAt}
        onOpenChange={(open) => {
          if (!open) setPayingId(null);
        }}
        onConfirm={confirmPay}
        submitting={registerPayment.isPending}
      />

      <DebtFormPanel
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
        title={t("debts.form.leaveConfirm")}
        description={t("debts.form.leaveConfirmDescription")}
        confirmLabel={t("debts.form.leaveDiscard")}
        onConfirm={() => {
          setConfirmLeaveForm(false);
          setForm(null);
        }}
      />

      <ConfirmModal
        open={writingOffDebt !== null}
        onOpenChange={(v) => !v && setWriteOffId(null)}
        title={t("debts.writeOff.confirmTitle")}
        description={
          writingOffDebt
            ? t(`debts.writeOff.confirmDescription.${writingOffDebt.direction}`, {
                name: writingOffDebt.counterparty,
                amount: formatMoney(calcRemaining(writingOffDebt), {
                  locale: i18n.language,
                  currency: writingOffDebt.currency,
                }),
              })
            : undefined
        }
        confirmLabel={t("debts.writeOff.confirm")}
        loading={writeOff.isPending}
        onConfirm={confirmWriteOff}
      />

      <DebtDeleteConfirm
        debt={deletingDebt}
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
