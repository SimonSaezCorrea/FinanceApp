import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";

import { accounts as accountsContract } from "@finance/contracts";
import { defaultCardId, selectableCards } from "../../accounts/lib/selectableCards";
import type { customFields, transactions } from "@finance/contracts";

import {
  useAccountMutations,
  useAccounts,
  useCreditStatements,
} from "../../accounts/hooks/useAccounts";
import { StatementQuestionDialog } from "../../accounts/components/StatementQuestionDialog";
import {
  statementQuestionsOf,
  useStatementQuestion,
} from "../../accounts/hooks/useStatementQuestion";
import { ApiRequestError } from "@finance/client";
import { amountToInput } from "../../../shared/lib/amountInput";
import { useIdempotencyKey } from "../../../shared/hooks/useIdempotencyKey";
import { FormNotice } from "../../../shared/ui/form";
import { Button } from "@finance/ui/src/shared/ui/button";
import { ConfirmModal, FormSurface } from "@finance/ui/src/shared/ui/overlay";
import { transactionsApi } from "../api/transactionsApi";
import { useTransactionMutations } from "../hooks/useTransactionMutations";
import { useTransferMutations } from "../hooks/useTransferMutations";
import { CustomFieldInputs } from "../../custom-fields/components/CustomFieldInputs";
import { useCustomFields, useFieldValueMutations } from "../../custom-fields/hooks/useCustomFields";
import {
  creationPayload,
  defaultsFor,
  fieldsFor,
  sendable,
  shapeOf,
} from "../../custom-fields/lib/fieldValues";
import { SaveAsTemplateDialog } from "../../movement-templates/components/SaveAsTemplateDialog";
import { useMovementTemplates } from "../../movement-templates/hooks/useMovementTemplates";
import { applyTemplate } from "../../movement-templates/lib/applyTemplate";
import { templateFromForm } from "../../movement-templates/lib/templateFromForm";
import { useRecurring } from "../../recurring/hooks/useRecurring";
import { useCategories } from "../../reference/hooks/useReference";
import { useCategoryCatalog } from "../../reference/hooks/useCategoryCatalog";
import { AttachmentsSection } from "./AttachmentsSection";
import { emptyTransactionForm as emptyForm } from "../lib/emptyForm";
import { TransactionFormPanel, type TransactionFormValue } from "./TransactionFormPanel";

function todayInput(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function dateInput(iso: string): string {
  return iso.slice(0, 10);
}

/**
 * Create OR edit a movement — the shell around `TransactionFormPanel`: it owns
 * the form state, the submit and the surface, the panel owns the layout.
 *
 * Three shapes go through here: an ordinary income/expense, a transfer (which
 * is created and edited as a PAIR through its own endpoints, FR-015), and a
 * duplicate (a create pre-filled from an existing movement, dated today).
 */
export function TransactionCreateModal({
  open,
  onOpenChange,
  initial,
  duplicateFrom,
  defaultBankAccountId,
  initialMode,
  lockAccount = false,
  initialTemplateId,
  forStatement,
  onDismiss,
  onSaved,
  size,
  nested,
}: Readonly<{
  open: boolean;
  onOpenChange: (v: boolean) => void;
  initial?: transactions.Transaction;
  duplicateFrom?: transactions.Transaction;
  defaultBankAccountId?: string;
  /** Force the initial nav tab on a brand-new movement (never applies with
   * `initial`/`duplicateFrom`, which always keep the source's own type) —
   * spec 019: `BillingSection` opens straight into "Prepagar" instead of
   * making the user pick it from the switch. */
  initialMode?: "PREPAY" | "TRANSFER";
  /** `"compact"` narrows the form when opened from a still-open detail panel;
   * this form stays `"default"` (full-size) even nested — see `nested`. */
  size?: "default" | "compact";
  /** Pass when this form is opened from a still-open detail panel (nested in
   * its own children) — elevates it above that panel regardless of `size`. */
  nested?: boolean;
  /**
   * Closed WITHOUT saving (cancel, the window's close control, the backdrop).
   * Lets the caller go back where the form was opened from — the detail panel —
   * instead of dropping the user all the way out to the list. Not fired after a
   * successful save: the saved data is what the caller then re-reads.
   */
  onDismiss?: () => void;
  /** The movement that was just created or updated — lets the caller point it
   *  out in the list, which is not necessarily at the top (rows are ordered by
   *  date, so one dated earlier lands further down). */
  onSaved?: (id: string) => void;
  /**
   * Opened from within one account's own view: the account is context, not a
   * choice, so the selector is hidden instead of offering a switch that would
   * move the movement out of the view the user is looking at.
   */
  lockAccount?: boolean;
  /** Open a brand-new movement already filled from this template ("Usar plantilla" in
   * Plantillas) — the same as picking it in the form's own template selector. */
  initialTemplateId?: string;
  /** Spec 045, "Cuadrar con el banco": a movement missing from THIS closed statement. It is dated
   * inside it (`from`/`to`, local days) and joins it without asking where it goes. */
  forStatement?: { id: string; currency: string; from: string; to: string };
}>) {
  const { t } = useTranslation();
  const { create, update } = useTransactionMutations();
  const transfer = useTransferMutations();
  const { prepayCreditStatement } = useAccountMutations();
  // One key per submission attempt, not per request — a retry of a failed
  // network call reuses it, but "Guardar y crear otro" must NOT: that would
  // reject the second record as a duplicate of the first (FR-002).
  const idempotencyKey = useIdempotencyKey();
  const question = useStatementQuestion();
  const { data: accountList } = useAccounts();
  const { data: fieldList } = useCustomFields();
  const { setValues } = useFieldValueMutations();
  const editing = Boolean(initial);
  // Movement templates (specs/037): only a brand-new movement is pre-filled from one,
  // never an edit or a duplicate (those already start from a movement).
  const offersTemplates = !editing && !duplicateFrom;
  const { data: templateList } = useMovementTemplates({
    enabled: open && offersTemplates && Boolean(initialTemplateId),
  });
  const { data: seriesList, isPending: seriesPending } = useRecurring();
  const { categories } = useCategoryCatalog();
  const { isPending: categoriesPending } = useCategories();
  const [saveAsOpen, setSaveAsOpen] = useState(false);

  const [form, setForm] = useState<TransactionFormValue>(() => emptyForm(todayInput()));
  // What the form looked like right after it finished prefilling — compared
  // against the live `form` to show "sin guardar" only once something has
  // actually changed, not for the mere fact of being in edit mode.
  const [baseline, setBaseline] = useState<TransactionFormValue | null>(null);
  // Receipts chosen BEFORE the movement exists: the id only shows up once it's
  // been created, and the panel must not close while they're still uploading.
  const [pendingAttachments, setPendingAttachments] = useState(0);
  const [createdId, setCreatedId] = useState<string | null>(null);
  // Distinguishes "saved, then closed" from "backed out" — both go through the
  // same `onOpenChange(false)`, but only the second one should return the user
  // to where they came from.
  const savedRef = useRef(false);
  const dirty = editing && JSON.stringify(form) !== JSON.stringify(baseline);
  // Asked before actually closing on top of pending edits — same guard
  // `AccountEditPanel` uses for its own "sin guardar".
  const [confirmLeave, setConfirmLeave] = useState(false);

  const closeForReal = useCallback(
    (v: boolean) => {
      if (!v) {
        if (!savedRef.current) onDismiss?.();
        savedRef.current = false;
      }
      onOpenChange(v);
    },
    [onDismiss, onOpenChange],
  );
  const handleOpenChange = useCallback(
    (v: boolean) => {
      // A successful save already closes itself (savedRef) — nothing to
      // confirm there, only when the user is backing out with edits pending.
      if (!v && dirty && !savedRef.current) {
        setConfirmLeave(true);
        return;
      }
      closeForReal(v);
    },
    [dirty, closeForReal],
  );
  const patch = useCallback(
    (p: Partial<TransactionFormValue>) => setForm((f) => ({ ...f, ...p })),
    [],
  );

  // Editing a transfer needs its OTHER leg, which the list row doesn't carry.
  const groupId = initial?.transferGroupId ?? null;
  const { data: transferPair } = useQuery({
    queryKey: ["transactions", "transfer", groupId],
    queryFn: () => transactionsApi.transfer.get(groupId!),
    enabled: open && groupId !== null,
  });

  // The statement's last day, or today when it closes later than that.
  const statementDay =
    forStatement && (forStatement.to < todayInput() ? forStatement.to : todayInput());
  const statementCurrency = forStatement?.currency;

  // Sync form state whenever the panel opens (create defaults or edit prefill).
  useEffect(() => {
    if (!open) return;
    const source = initial ?? duplicateFrom;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- prefill on open, not a derived value
    setCreatedId(null);
    const bankAccountId = source?.bankAccountId ?? defaultBankAccountId ?? "";
    // A brand-new expense on a CREDIT_CARD account has no "Cuenta propia"
    // choice (see TransactionFormPanel) — default straight to its primary
    // card instead of leaving the required field unset.
    const defaultAccount = accountList?.find((a) => a.id === bankAccountId);
    // A duplicate is a NEW movement: a card deactivated since then gives way to
    // the account's default one. Editing keeps whatever card it had.
    const keepsCard =
      !!source?.cardId &&
      (!!initial || !!selectableCards(defaultAccount).some((c) => c.id === source.cardId));
    const initialCardId = keepsCard
      ? source!.cardId!
      : defaultAccount?.type === "CREDIT_CARD" && (!source || !!source.cardId)
        ? defaultCardId(defaultAccount)
        : "";
    const prefilled: TransactionFormValue = {
      ...emptyForm(initial ? dateInput(initial.occurredAt) : (statementDay ?? todayInput())),
      mode: source?.transferGroupId ? "TRANSFER" : (source?.type ?? initialMode ?? "EXPENSE"),
      // Amounts come back as decimal strings ("32000.0000", "9.0600"): the form holds
      // them as typed — no padding zeros, but the cents a dollar movement really has.
      amount: source?.amount ? amountToInput(source.amount) : "",
      currency: source?.currency ?? "CLP",
      bankAccountId,
      cardId: initialCardId,
      financeCharge: source?.financeCharge ?? false,
      categoryId: source?.categoryId ?? "",
      recurringExpenseId: source?.recurringExpenseId ?? "",
      description: source?.description ?? "",
      observation: source?.observation ?? "",
      emisor: source?.emisor ?? "",
      receptor: source?.receptor ?? "",
      lugar: source?.lugar ?? "",
    };
    setForm(prefilled);
    // A transfer's baseline isn't complete yet — its own effect below fills in
    // the destination side once `transferPair` loads and updates this too.
    setBaseline(prefilled);
  }, [open, initial, duplicateFrom, defaultBankAccountId, initialMode, accountList, statementDay]);

  // Both legs of a transfer, once loaded: the form always edits it from the
  // outgoing side, whichever row the user actually clicked.
  useEffect(() => {
    if (!open || !transferPair) return;
    const withPair = (f: TransactionFormValue): TransactionFormValue => ({
      ...f,
      mode: "TRANSFER",
      bankAccountId: transferPair.outgoing.bankAccountId ?? "",
      toBankAccountId: transferPair.incoming.bankAccountId ?? "",
      currency: transferPair.outgoing.currency,
      amount: amountToInput(transferPair.outgoing.amount),
      amountIn: amountToInput(transferPair.incoming.amount),
      // What a saved transfer holds is the person's, never to be re-estimated.
      amountInEdited: true,
    });
    // eslint-disable-next-line react-hooks/set-state-in-effect -- prefill from a fetched pair
    setForm(withPair);
    // Part of the initial load, not a user edit — folds into the baseline the
    // same way, or the destination side would read as an unsaved change.
    setBaseline((b) => (b ? withPair(b) : b));
  }, [open, transferPair]);

  // With the selector hidden there's no account change handler to carry the
  // account's currency into the form, so mirror it here once the account loads.
  useEffect(() => {
    if (!open || initial || !defaultBankAccountId) return;
    const acc = accountList?.find((a) => a.id === defaultBankAccountId);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- prefill on open, not a derived value
    if (acc) setForm((f) => ({ ...f, currency: statementCurrency ?? acc.currency }));
  }, [open, initial, defaultBankAccountId, accountList, statementCurrency]);

  const accounts = accountList ?? [];
  // For a new movement, only active accounts; when editing, also keep the
  // movement's own (possibly inactive) account selectable.
  const selectable = editing
    ? accounts.filter((a) => a.status === "ACTIVE" || a.id === initial?.bankAccountId)
    : accounts.filter((a) => a.status === "ACTIVE");

  const isTransfer = form.mode === "TRANSFER";
  const isPrepay = form.mode === "PREPAY";
  const selectedAccount = accounts.find((a) => a.id === form.bankAccountId);
  const isCreditLine = selectedAccount?.type === "CREDIT_CARD";
  const needsCard = !isTransfer && form.mode === "EXPENSE" && isCreditLine;
  const noCardsAvailable = needsCard && (selectedAccount?.cards.length ?? 0) === 0;

  // Spec 019: a prepago targets the account's currently OPEN period —
  // resolved here (not typed by the user) since the form only shows the
  // account, not a period picker.
  const { data: prepayStatements } = useCreditStatements(isPrepay ? form.bankAccountId : "");
  // Spec 028: only the account-currency period takes a prepago.
  const openStatementId = prepayStatements?.find(
    (s) => s.status === "OPEN" && s.currency === selectedAccount?.currency,
  )?.id;

  const pending =
    create.isPending ||
    update.isPending ||
    transfer.create.isPending ||
    transfer.update.isPending ||
    prepayCreditStatement.isPending;
  // Spec 030: across currencies the destination amount is its own figure, and the
  // submit must never fall back to the origin's (US$100 is not $100).
  const transferDestination = isTransfer
    ? accountList?.find((a) => a.id === form.toBankAccountId)
    : undefined;
  const transferCrossCurrency =
    transferDestination !== undefined && transferDestination.currency !== form.currency;
  const outsideStatement =
    !!forStatement && (form.date < forStatement.from || form.date > forStatement.to);
  const canSubmit =
    !!form.amount &&
    !outsideStatement &&
    !!form.bankAccountId &&
    (!isTransfer || !!form.toBankAccountId) &&
    (!transferCrossCurrency || Number(form.amountIn) > 0) &&
    (!isPrepay || (!!form.prepayFromAccountId && !!openStatementId)) &&
    !(needsCard && !form.cardId) &&
    !noCardsAvailable &&
    !pending;

  /** Resets what changes movement to movement, keeps the working context. */
  function resetForNext() {
    setForm((f) => ({
      ...f,
      amount: "",
      amountIn: "",
      amountInEdited: false,
      description: "",
      categoryId: "",
      observation: "",
      emisor: "",
      receptor: "",
      lugar: "",
      customFields: null,
    }));
    // Back to the amount, which is where the next movement starts.
    document.querySelector<HTMLInputElement>('[data-testid="tx-amount"]')?.focus();
  }

  // Custom fields (specs/036). Untouched (`null`): a new movement shows the defaults
  // that apply to what's being written, an edit or a duplicate what the source holds.
  const fields = fieldList ?? [];
  const legShape = (bankAccountId: string) => ({
    kind: "TRANSFER" as const,
    bankAccountId,
    cardKind: null,
  });
  const fieldShape = isTransfer
    ? legShape(form.bankAccountId)
    : shapeOf(
        {
          type: form.mode === "INCOME" ? "INCOME" : "EXPENSE",
          bankAccountId: form.bankAccountId || null,
          cardId: form.cardId || null,
        },
        accounts,
      );
  const sourceValues = (initial ?? duplicateFrom)?.customFields;
  const fieldValues =
    form.customFields ?? (sourceValues ? { ...sourceValues } : defaultsFor(fields, fieldShape));
  const shownFields = isPrepay
    ? []
    : isTransfer
      ? fields.filter(
          (f) =>
            fieldsFor([f], legShape(form.bankAccountId), fieldValues).length > 0 ||
            fieldsFor([f], legShape(form.toBankAccountId), fieldValues).length > 0,
        )
      : fieldsFor(fields, fieldShape, editing ? fieldValues : undefined);
  const setFieldValue = (fieldId: string, value: customFields.CustomFieldValue | null) => {
    const next = { ...fieldValues };
    if (value === null) delete next[fieldId];
    else next[fieldId] = value;
    patch({ customFields: next });
  };

  /** "Usar plantilla" (picked in Movimientos' "Nuevo movimiento ▾", its shortcuts or
   * Plantillas): the form takes the template's values (FR-006) — nothing is created, every
   * field stays editable, and saving goes through the ordinary create. */
  function pickTemplate(id: string) {
    const template = templateList?.find((tpl) => tpl.id === id);
    if (!template) return;
    setForm((current) =>
      applyTemplate(template, {
        accounts,
        selectableIds: new Set(selectable.map((a) => a.id)),
        lockedAccountId: lockAccount ? current.bankAccountId || undefined : undefined,
        categories,
        recurringIds: new Set((seriesList ?? []).map((r) => r.id)),
        fields,
        current,
      }),
    );
  }
  // "Usar plantilla" from outside the form: once per opening, after the prefill above and once
  // the lists the template is checked against have settled (else a card or category reads as gone).
  const appliedTemplateFor = useRef<string | null>(null);
  useEffect(() => {
    if (!open) {
      appliedTemplateFor.current = null;
      return;
    }
    if (!initialTemplateId || appliedTemplateFor.current === initialTemplateId) return;
    // Settled, not necessarily successful: a list that failed to load must not leave the form
    // unfilled — the template's category or series is then simply left for the person.
    if (!templateList || !accountList || seriesPending || categoriesPending) return;
    appliedTemplateFor.current = initialTemplateId;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- prefill on open, not a derived value
    pickTemplate(initialTemplateId);
  });
  const canSaveAsTemplate = offersTemplates && (form.mode === "EXPENSE" || form.mode === "INCOME");

  function submit(keepOpen = false, statementAnswers?: transactions.StatementAnswers) {
    const done = (saved?: { id?: string }) => {
      toast.success(editing ? t("transactions.updated") : t("transactions.created"));
      // This attempt succeeded — the next submit (another entry, or a future
      // reopening) is a genuinely new one and needs its own key.
      if (!editing) idempotencyKey.reset();
      savedRef.current = true;
      const savedId = saved?.id ?? initial?.id;
      if (savedId) onSaved?.(savedId);
      // Deferred receipts: hand the section the fresh id so it can flush them,
      // and stay open until they've landed (or failed with a Retry offered).
      if (!editing && saved?.id && pendingAttachments > 0) {
        setCreatedId(saved.id);
        return;
      }
      if (keepOpen) resetForNext();
      else handleOpenChange(false);
    };
    const handlers = {
      onSuccess: done,
      onError: (err: unknown) => {
        // Answered, it is a different request: the refused attempt's key can't carry it.
        const resend = (answers: transactions.StatementAnswers) => {
          idempotencyKey.reset();
          submit(keepOpen, answers);
        };
        const questions = statementQuestionsOf(err);
        if (
          !statementAnswers &&
          questions.length > 0 &&
          questions.every((q) => q.statementId === forStatement?.id && q.blocked === null)
        ) {
          resend(
            questions.map((q) => ({
              statementId: q.statementId,
              include: true,
              expectedTotal: q.newTotal,
            })),
          );
          return;
        }
        if (question.ask(err, resend)) return;
        const code = err instanceof ApiRequestError ? err.code : "INTERNAL_ERROR";
        toast.error(t(`errors.${code}`, { defaultValue: t("errors.INTERNAL_ERROR") }));
      },
    };

    const occurredAt = new Date(`${form.date}T00:00:00`).toISOString();

    if (isTransfer) {
      const destination = accounts.find((a) => a.id === form.toBankAccountId);
      const body = {
        fromBankAccountId: form.bankAccountId,
        toBankAccountId: form.toBankAccountId,
        amountOut: form.amount,
        amountIn: form.amountIn || form.amount,
        currencyOut: form.currency,
        currencyIn: destination?.currency ?? form.currency,
        occurredAt,
        description: form.description || undefined,
        categoryId: form.categoryId || undefined,
        observation: form.observation || undefined,
        emisor: form.emisor || undefined,
        receptor: form.receptor || undefined,
        lugar: form.lugar || undefined,
        outgoingCustomFields: creationPayload(fields, legShape(form.bankAccountId), fieldValues),
        incomingCustomFields: creationPayload(fields, legShape(form.toBankAccountId), fieldValues),
      } satisfies transactions.CreateTransfer;

      // A transfer's own surface has no attachment step, so it just closes.
      const transferHandlers = { onSuccess: () => done(), onError: handlers.onError };
      // An edit sends `null` to CLEAR the category; a create just omits it.
      if (groupId)
        transfer.update.mutate(
          {
            groupId,
            body: (({ outgoingCustomFields: _o, incomingCustomFields: _i, ...rest }) => ({
              ...rest,
              categoryId: form.categoryId || null,
            }))(body),
          },
          transferHandlers,
        );
      else
        transfer.create.mutate(
          { body, idempotencyKey: idempotencyKey.current() },
          transferHandlers,
        );
      return;
    }

    if (isPrepay) {
      // A prepago is never edited AS a prepago through this form (editing an
      // existing one is an ordinary "Gasto" edit — see TransactionFormPanel's
      // own comment) — this branch only ever creates a new one.
      prepayCreditStatement.mutate(
        {
          id: form.bankAccountId,
          statementId: openStatementId!,
          body: {
            fromAccountId: form.prepayFromAccountId,
            amount: form.amount,
            paidAt: occurredAt,
            target: form.prepayTarget,
          },
          idempotencyKey: idempotencyKey.current(),
        },
        { onSuccess: () => done(), onError: handlers.onError },
      );
      return;
    }

    const selected = accounts.find((a) => a.id === form.bankAccountId);
    // Only CHECKING/SIGHT/CREDIT_CARD carry cards; anything else must send none.
    const cardable = !!selected && accountsContract.isCardableAccountType(selected.type);
    const body = {
      type: form.mode as transactions.TransactionType,
      amount: form.amount,
      currency: form.currency,
      occurredAt,
      bankAccountId: form.bankAccountId,
      cardId: form.mode === "INCOME" || !cardable ? undefined : form.cardId || undefined,
      financeCharge: form.financeCharge || undefined,
      categoryId: form.categoryId || undefined,
      recurringExpenseId: form.recurringExpenseId || undefined,
      description: form.description || undefined,
      observation: form.observation || undefined,
      emisor: form.emisor || undefined,
      receptor: form.receptor || undefined,
      lugar: form.lugar || undefined,
      statementAnswers,
    } satisfies transactions.CreateTransaction;

    if (editing && initial) {
      // The movement's own fields and its custom field values are saved apart: the
      // values go through their own endpoint (specs/036), only when they changed.
      const before = initial.customFields ?? {};
      const changes: Record<string, customFields.CustomFieldValue | null> = {};
      if (form.customFields) {
        for (const f of fields) {
          const next = sendable(f, fieldValues[f.id] ?? null);
          if ((before[f.id] ?? null) !== next) changes[f.id] = next;
        }
      }
      const saveValues = (saved?: { id?: string }) => {
        if (Object.keys(changes).length === 0) return done(saved);
        setValues.mutate(
          { transactionId: initial.id, values: changes },
          { onSuccess: () => done(saved), onError: handlers.onError },
        );
      };
      update.mutate(
        {
          id: initial.id,
          body: {
            ...body,
            categoryId: form.categoryId || null,
            recurringExpenseId: form.recurringExpenseId || null,
          },
        },
        { ...handlers, onSuccess: saveValues },
      );
    } else
      create.mutate(
        {
          body: { ...body, customFields: creationPayload(fields, fieldShape, fieldValues) },
          idempotencyKey: idempotencyKey.current(),
        },
        handlers,
      );
  }

  return (
    <>
      <FormSurface
        open={open}
        onOpenChange={handleOpenChange}
        mode={editing ? "edit" : "create"}
        // A movement's form is tall and is often opened from the very table it
        // will change, which stays visible behind the panel.
        surface="panel"
        size={size}
        nested={nested}
        // The visible title is the description, edited inside the body — the
        // header carries only the eyebrow naming what this surface is.
        eyebrow={editing ? t("transactions.form.editEyebrow") : t("transactions.form.newEyebrow")}
        title={
          <span className="sr-only">
            {editing ? t("transactions.edit") : t("transactions.new")}
          </span>
        }
        headerAside={lockAccount ? selectedAccount?.name : undefined}
        // The header's ✕ is already the way out; a Cancel button beside the two
        // save actions would be a third button competing for the same corner.
        hideCancel
        submitLabel={t("transactions.form.submit")}
        onSubmit={() => submit(false)}
        canSubmit={canSubmit}
        submitting={pending}
        dirty={dirty}
        // "Save and create another" only makes sense while creating.
        extraActions={
          editing ? undefined : (
            <Button
              type="button"
              variant="ghost"
              className="mr-auto"
              disabled={!canSubmit}
              onClick={() => submit(true)}
            >
              {t("transactions.form.saveAndNew")}
            </Button>
          )
        }
      >
        <div className="flex flex-col gap-5">
          {outsideStatement ? (
            <FormNotice tone="warning">{t("accounts.reconcile.outside")}</FormNotice>
          ) : null}
          <TransactionFormPanel
            value={form}
            onChange={patch}
            accounts={accounts}
            selectable={selectable}
            editing={editing}
            // In transfer mode this locks the ORIGIN row instead of hiding the
            // account row: the origin is the account being viewed, only the
            // destination is a choice.
            accountLocked={lockAccount && !!form.bankAccountId}
            original={initial ?? null}
            customFields={
              shownFields.length > 0 ? (
                <CustomFieldInputs
                  fields={shownFields}
                  values={fieldValues}
                  onChange={setFieldValue}
                />
              ) : null
            }
            // Offered from inside an account too: the whole pair can be created
            // from here (this account is just the source, pre-filled), and
            // `accountLocked` above already reveals the selector in transfer mode
            // so the origin can still be changed.
            allowTransfer={!forStatement}
            inClosedStatement={!!forStatement}
            attachments={
              <AttachmentsSection
                transactionId={initial?.id ?? createdId ?? undefined}
                onPendingCountChange={setPendingAttachments}
                onPendingSettled={(allSucceeded) => {
                  // A failed upload keeps the panel open showing its Retry; a clean
                  // run closes it, since the movement itself is already saved.
                  if (allSucceeded) handleOpenChange(false);
                }}
              />
            }
          />
          {canSaveAsTemplate ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="self-start"
              onClick={() => setSaveAsOpen(true)}
            >
              {t("templates.saveAs.action")}
            </Button>
          ) : null}
        </div>
      </FormSurface>

      <StatementQuestionDialog question={question} />

      <SaveAsTemplateDialog
        open={saveAsOpen}
        onOpenChange={setSaveAsOpen}
        hasAmount={/[1-9]/.test(form.amount)}
        defaultName={form.description}
        buildBody={(name, keepAmount) =>
          templateFromForm(form, { name, keepAmount, accounts, fields, fieldValues })
        }
      />

      <ConfirmModal
        open={confirmLeave}
        onOpenChange={(v) => !v && setConfirmLeave(false)}
        title={t("transactions.form.leaveConfirm")}
        description={t("transactions.form.leaveConfirmDescription")}
        confirmLabel={t("transactions.form.leaveDiscard")}
        onConfirm={() => {
          setConfirmLeave(false);
          closeForReal(false);
        }}
      />
    </>
  );
}
