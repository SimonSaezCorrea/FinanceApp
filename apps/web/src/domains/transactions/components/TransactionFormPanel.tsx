import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";

import { accounts as accountsContract } from "@finance/contracts";
import type { accounts, customFields, transactions } from "@finance/contracts";
import { currencyScale, formatMoney } from "@finance/money";

import { accountMetaLine, cardMetaLine } from "../../accounts/lib/accountMeta";
import { defaultCardId, selectableCards } from "../../accounts/lib/selectableCards";
import { useCreditStatements } from "../../accounts/hooks/useAccounts";
import { CurrencyField } from "../../reference/components/CurrencyField";
import { useAllowedCurrencies } from "../../reference/hooks/useAllowedCurrencies";
import { useCurrencies } from "../../reference/hooks/useReference";
import {
  formatTypedAmount,
  groupingLocaleFor,
  limitDecimals,
  parseTypedAmount,
} from "../../../shared/lib/amountInput";
import { cn } from "@finance/ui/src/shared/lib/cn";
import { resolveCurrencySymbol } from "../../../shared/lib/currencySymbol";
import { CategorySelectField } from "../../categories/components/CategorySelectField";
import { useCategoryCatalog } from "../../reference/hooks/useCategoryCatalog";
import { useRecurring } from "../../recurring/hooks/useRecurring";
import { DetailRow } from "@finance/ui/src/shared/ui/detail-row";
import {
  FormBigTextField,
  FormDateField,
  FormMoreDetails,
  FormSelectField,
  FormSwitchField,
  FormTextField,
  FormTextareaField,
} from "../../../shared/ui/form";
import { Segmented } from "../../../shared/ui/segmented";
import { projectedAfterSave } from "../lib/projectedBalance";
import { TransferFields } from "./TransferFields";

/** Everything the movement form edits. Owned by the shell, rendered here. */
export interface TransactionFormValue {
  /** `TRANSFER`/`PREPAY` are form modes, not `TransactionType`s — the API keeps
   * a transfer as an EXPENSE + an INCOME (see `createTransferSchema`), and a
   * prepago goes through its own endpoint entirely (see `PrepayFields`). */
  mode: transactions.TransactionType | "TRANSFER" | "PREPAY";
  amount: string;
  currency: string;
  bankAccountId: string;
  /** Destination account, transfer mode only. */
  toBankAccountId: string;
  /** Amount landing on the destination, transfer mode only. Only meaningful across
   * currencies (a same-currency transfer moves the origin's amount). */
  amountIn: string;
  /** The person typed `amountIn` (or it came from a saved transfer): the estimate must stop
   * rewriting it. Spec 030. */
  amountInEdited: boolean;
  /** The account funding a prepago, prepay mode only (spec 019) — `bankAccountId`
   * is the CREDIT_CARD account being abonada, same as any other mode. */
  prepayFromAccountId: string;
  /** Which statement the prepago lowers: the open one, or the one after it (an automatic
   * payment charges the open one in full). Prepay mode only. */
  prepayTarget: "CURRENT" | "NEXT";
  cardId: string;
  /** Issuer charge on the credit account itself (interest, fee): no card. */
  financeCharge: boolean;
  /** Catalogue category id, `""` for none. */
  categoryId: string;
  /** The recurring series this movement pays, `""` for none — it then shows in
   * that series' occurrence history. */
  recurringExpenseId: string;
  description: string;
  observation: string;
  emisor: string;
  receptor: string;
  lugar: string;
  date: string;
  /** Custom field values (specs/036); `null` = untouched, the shell then shows the
   * defaults (new movement) or what the source holds (edit, duplicate). */
  customFields: Record<string, customFields.CustomFieldValue> | null;
}

/** Amount/sign color per selected nav tab — the same red/green/blue the type
 * switch's own active pill already uses. */
const AMOUNT_TONE_CLASS = {
  destructive: "text-destructive",
  success: "text-success",
  info: "text-info",
  accent: "text-accent",
} as const;

/** The "0" placeholder tinted the SAME tone, just dimmed — not the neutral
 * `text-muted-foreground` every other field's placeholder uses, which read as
 * white/uncolored against a red or green amount and made the tab's own color
 * look like it only applied once you'd typed something. */
const AMOUNT_PLACEHOLDER_TONE_CLASS = {
  destructive: "placeholder:text-destructive/50",
  success: "placeholder:text-success/50",
  info: "placeholder:text-info/50",
  accent: "placeholder:text-accent/50",
} as const;

interface Props {
  value: TransactionFormValue;
  onChange: (patch: Partial<TransactionFormValue>) => void;
  accounts: accounts.BankAccount[];
  /** Accounts offered in the selectors (active ones + the edited movement's own). */
  selectable: accounts.BankAccount[];
  editing: boolean;
  /** Hidden account selector: the form was opened from inside one account. */
  accountLocked?: boolean;
  /** The movement being edited — needed to undo its own effect on the balance. */
  original?: transactions.Transaction | null;
  /** Transfers are only offered where the whole pair can be created. */
  allowTransfer?: boolean;
  /** The movement joins a closed statement (spec 045): no Prepagar, which pays the OPEN one, and no
   * "after this movement", which a statement already paid wouldn't change. */
  inClosedStatement?: boolean;
  /** Attachments section, injected by the shell. */
  attachments?: ReactNode;
  /** The person's custom field rows (specs/036), injected by the shell. */
  customFields?: ReactNode;
  /** Editing a movement TEMPLATE (specs/037): no date, no projected balance and only
   * Gasto/Ingreso — a template is neither a transfer nor a prepago. */
  templateMode?: boolean;
}

/**
 * The movement form's content: the description as the editable title, the
 * amount as the protagonist (signed, with its currency), the type switch, and
 * then label/value rows — date, category, account, card, projected balance —
 * plus the optional details. No overlay: the shell owns that.
 */
export function TransactionFormPanel({
  value,
  onChange,
  accounts: accountList,
  selectable,
  editing,
  accountLocked = false,
  original,
  allowTransfer = false,
  inClosedStatement = false,
  attachments,
  customFields,
  templateMode = false,
}: Readonly<Props>) {
  const { t, i18n } = useTranslation();
  const { data: currencies } = useCurrencies();
  const { optionsFor } = useCategoryCatalog();
  const { data: series } = useRecurring();

  const isTransfer = value.mode === "TRANSFER";
  const isPrepay = value.mode === "PREPAY";
  // A transfer's/prepago's own side is an expense on the source account, which
  // is what the projected balance and the card rules below need to reason about.
  const type: transactions.TransactionType =
    value.mode === "TRANSFER" || value.mode === "PREPAY" ? "EXPENSE" : value.mode;
  const isIncome = type === "INCOME";
  // A signed color per navigation tab, not just the sign glyph — the amount
  // reads as red/green/blue from across the panel, same as the type switch's
  // own active pill color.
  const amountTone = isTransfer
    ? "info"
    : isPrepay
      ? "accent"
      : isIncome
        ? "success"
        : "destructive";
  const selectedAccount = accountList.find((a) => a.id === value.bankAccountId);
  const isCreditLine = selectedAccount?.type === "CREDIT_CARD";
  // Spec 039: a credit card account only takes movements in currencies it has credit in (its
  // own and each of `creditPools`); the API refuses the rest, so the picker doesn't offer them.
  const allowedCodes = useAllowedCurrencies().map((c) => c.code);
  const creditCurrencies = selectedAccount
    ? [selectedAccount.currency, ...(selectedAccount.creditPools ?? []).map((p) => p.currency)]
    : [];
  const currencyExclude = isCreditLine
    ? allowedCodes.filter((code) => !creditCurrencies.includes(code) && code !== value.currency)
    : undefined;
  const isCardable =
    !!selectedAccount && accountsContract.isCardableAccountType(selectedAccount.type);
  // A card is REQUIRED only for credit-line expenses; optional for other cardable
  // accounts. A transfer/prepago never carries one (FR-019 / spec 019).
  const needsCard =
    !isTransfer && !isPrepay && type === "EXPENSE" && isCreditLine && !value.financeCharge;
  const showCard =
    !isTransfer && !isPrepay && type === "EXPENSE" && isCardable && !value.financeCharge;
  // Deactivated cards aren't offered, except the one this movement already has.
  const cards = selectableCards(selectedAccount, original?.cardId);
  const noCardsAvailable = needsCard && cards.length === 0;

  const typeLabel = (accType: accounts.AccountType) => t(`accounts.type.${accType}`);
  const accountOptions = selectable.map((a) => ({
    value: a.id,
    label: a.status === "ACTIVE" ? a.name : `${a.name} · ${t("accounts.status.INACTIVE")}`,
    description: accountMetaLine(a, typeLabel),
  }));
  // "Cuenta propia" first: an expense on a cardable account doesn't NEED a
  // card (paid straight out of the account — a transfer out, a cash-like
  // withdrawal) — same convention `installments`' own merged card field uses,
  // so the default reads as a real choice instead of "nothing picked yet".
  // A CREDIT_CARD account's own expense has no such choice — it's never paid
  // "straight out of the account" (there's no cash balance to draw from), so
  // "Cuenta propia" is dropped and the primary card is offered as the default.
  const cardOptions = [
    ...(needsCard ? [] : [{ value: "", label: t("transactions.form.ownAccount") }]),
    ...cards.map((c) => ({
      value: c.id,
      label: c.name,
      description: selectedAccount ? cardMetaLine(selectedAccount, c, typeLabel) : undefined,
    })),
  ];

  const selectedCard = selectedAccount?.cards.find((c) => c.id === value.cardId);
  // On a credit-drawn movement the money doesn't leave a balance — it eats into
  // the limit, so the row projects the AVAILABLE CREDIT instead.
  const projected = projectedAfterSave({
    account: selectedAccount,
    type,
    amount: value.amount,
    original,
    card: selectedCard,
  });

  const locale = groupingLocaleFor(value.currency, i18n.language);

  // Prepay mode (spec 019): the OPEN period of the selected CREDIT_CARD
  // account — fetched only when relevant, to show what's currently owed
  // (same figure `PayStatementPanel` already shows for a closed one).
  const { data: prepayStatements } = useCreditStatements(isPrepay ? value.bankAccountId : "");
  // Spec 028: a prepago only ever targets the ACCOUNT-currency period (a card's
  // limit in another currency has no prepago), never an open foreign one.
  const prepayCurrency = accountList.find((a) => a.id === value.bankAccountId)?.currency;
  const openStatement =
    prepayStatements?.find((s) => s.status === "OPEN" && s.currency === prepayCurrency) ?? null;
  // A prepago's source is any of the user's own accounts with real cash —
  // never a CREDIT_CARD one, and never the account being prepaid itself.
  const prepaySourceOptions = selectable
    .filter((a) => a.type !== "CREDIT_CARD" && a.id !== value.bankAccountId)
    .map((a) => ({
      value: a.id,
      label: a.status === "ACTIVE" ? a.name : `${a.name} · ${t("accounts.status.INACTIVE")}`,
      description: accountMetaLine(a, typeLabel),
    }));

  function handleAccountChange(id: string) {
    const acc = accountList.find((a) => a.id === id);
    // A CREDIT_CARD account has no "Cuenta propia" option (see `cardOptions`
    // above) — default straight to its primary card instead of leaving the
    // required field unset.
    onChange({
      bankAccountId: id,
      cardId: acc?.type === "CREDIT_CARD" ? defaultCardId(acc) : "",
      // Neither Ingreso nor Traspaso exist on a credit-line account (its
      // balance only moves through its own billing) — force back to Gasto.
      // "Prepagar" stays valid across two CREDIT_CARD accounts.
      ...(acc?.type === "CREDIT_CARD" && (value.mode === "INCOME" || value.mode === "TRANSFER")
        ? { mode: "EXPENSE" }
        : {}),
      ...(acc?.type !== "CREDIT_CARD" && value.mode === "PREPAY" ? { mode: "EXPENSE" } : {}),
      ...(acc ? { currency: acc.currency } : {}),
    });
  }

  // A CREDIT_CARD account's balance only ever moves through its own billing —
  // there's no "ingreso" or "traspaso" to record against it directly, so those
  // are replaced by "Prepagar" (spec 019: abonar the currently OPEN period
  // early, without waiting for a closed facturación). "Gasto" stays available
  // for an issuer charge or a manual purchase.
  const typeOptions: {
    value: TransactionFormValue["mode"];
    label: string;
    activeClassName?: string;
  }[] = [
    {
      value: "EXPENSE",
      label: t("transactions.type.EXPENSE"),
      activeClassName: "bg-destructive/15 font-semibold text-destructive",
    },
    ...(isCreditLine && (templateMode || inClosedStatement)
      ? []
      : isCreditLine
        ? [
            {
              value: "PREPAY" as const,
              label: t("transactions.type.PREPAY"),
              // Accent, not destructive: same tone `BillingSection`'s own "Pagar"/
              // "Prepagar" buttons use for an action that moves money FORWARD
              // (paying down debt), as opposed to Gasto (which creates it).
              activeClassName: "bg-accent/15 font-semibold text-accent",
            },
          ]
        : [
            {
              value: "INCOME" as const,
              label: t("transactions.type.INCOME"),
              activeClassName: "bg-success/15 font-semibold text-success",
            },
          ]),
    ...(allowTransfer && !isCreditLine
      ? [
          {
            value: "TRANSFER" as const,
            label: t("transactions.type.TRANSFER"),
            activeClassName: "bg-info/15 font-semibold text-info",
          },
        ]
      : []),
  ];

  const optionalDetails: {
    key: keyof TransactionFormValue;
    label: string;
    placeholder: string;
  }[] = [
    {
      key: "emisor",
      label: t("transactions.form.emisor"),
      placeholder: t("transactions.form.emisorEmpty"),
    },
    {
      key: "receptor",
      label: t("transactions.form.receptor"),
      placeholder: t("transactions.form.receptorEmpty"),
    },
    {
      key: "lugar",
      label: t("transactions.form.lugar"),
      placeholder: t("transactions.form.lugarEmpty"),
    },
  ];

  // Gasto / Ingreso (and Prepagar / Traspaso where they apply).
  const typeSwitch =
    typeOptions.length > 1 ? (
      <Segmented
        aria-label={t("transactions.form.type")}
        value={value.mode}
        onChange={(v: TransactionFormValue["mode"]) => {
          // A category that doesn't fit the new type (an expense one on an
          // income) is dropped rather than left for the API to refuse.
          const nextType = v === "INCOME" || v === "EXPENSE" ? v : undefined;
          const keepsCategory =
            !value.categoryId || optionsFor(nextType).some((o) => o.value === value.categoryId);
          // Neither an income nor a transfer can carry a card.
          onChange({
            mode: v,
            ...(v === "EXPENSE" ? {} : { cardId: "" }),
            ...(keepsCategory ? {} : { categoryId: "" }),
          });
        }}
        className="w-full"
        variant="neutral"
        options={typeOptions}
      />
    ) : null;

  return (
    <div className="flex flex-col gap-5">
      {templateMode ? (
        <>
          {/* A template's amount is optional and its name is the title, so the amount
              is a plain field beside the type, with its hint right under it. */}
          <div className="flex flex-col gap-1.5">
            <div className={cn("grid grid-cols-1 gap-2.5", typeSwitch && "sm:grid-cols-2")}>
              {typeSwitch}
              <div className="flex gap-1.5">
                <div className="relative min-w-0 flex-1">
                  <span
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
                    aria-hidden
                  >
                    {resolveCurrencySymbol(value.currency, currencies, i18n.language)}
                  </span>
                  <input
                    id="tx-amount"
                    inputMode={currencyScale(value.currency) > 0 ? "decimal" : "numeric"}
                    data-testid="tx-amount"
                    value={formatTypedAmount(value.amount, locale)}
                    onChange={(e) =>
                      onChange({
                        amount: parseTypedAmount(
                          e.target.value,
                          locale,
                          currencyScale(value.currency),
                        ),
                      })
                    }
                    placeholder={t("templates.form.amountPlaceholder")}
                    aria-describedby="tx-amount-hint"
                    className="h-11 w-full rounded-md border border-input bg-background pl-7 pr-3 text-right text-base font-semibold tabular-nums placeholder:font-normal placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm"
                    aria-label={t("transactions.form.amount")}
                  />
                </div>
                <CurrencyField
                  id="tx-currency"
                  variant="inline"
                  className="w-auto shrink-0"
                  value={value.currency}
                  onChange={(currency) =>
                    onChange({
                      currency,
                      amount: limitDecimals(value.amount, currencyScale(currency)),
                    })
                  }
                  exclude={currencyExclude}
                  searchPlaceholder={t("common.search")}
                  noResultsLabel={t("common.noResults")}
                  aria-label={t("transactions.form.currency")}
                />
              </div>
            </div>
            <p id="tx-amount-hint" className="text-right text-xs text-muted-foreground">
              {t("templates.form.amountHint")}
            </p>
          </div>
          <FormTextField
            id="tx-desc"
            label={t("transactions.form.description")}
            value={value.description}
            onChange={(description) => onChange({ description })}
            placeholder={t("templates.form.descriptionPlaceholder")}
            showEditIcon
          />
        </>
      ) : (
        <>
          {/* The description IS the movement's title: it's what the list shows and
            what the user is actually naming. */}
          <FormBigTextField
            id="tx-desc"
            value={value.description}
            onChange={(description) => onChange({ description })}
            placeholder={t("transactions.form.description")}
            aria-label={t("transactions.form.description")}
            showEditIcon
          />

          {/* Amount: sign on the left, figure as the protagonist, currency trailing.
            Both colored by the selected nav tab (red/green/blue) — the sign
            alone said too little at a glance. Sticky so it stays on screen once
            a numeric keyboard eats the viewport. */}
          <div className="sticky top-0 z-10 flex items-baseline gap-3 border-b border-border bg-card pb-3">
            <span
              className={cn("text-3xl font-semibold", AMOUNT_TONE_CLASS[amountTone])}
              aria-hidden
            >
              {isTransfer ? "±" : isIncome ? "+" : "−"}
            </span>
            <span
              className={cn("shrink-0 text-2xl font-bold", AMOUNT_TONE_CLASS[amountTone])}
              aria-hidden
            >
              {resolveCurrencySymbol(value.currency, currencies, i18n.language)}
            </span>
            <input
              inputMode={currencyScale(value.currency) > 0 ? "decimal" : "numeric"}
              data-testid="tx-amount"
              value={formatTypedAmount(value.amount, locale)}
              // A peso has no cents, a dollar has two: the cents a movement really has can be typed.
              onChange={(e) =>
                onChange({
                  amount: parseTypedAmount(e.target.value, locale, currencyScale(value.currency)),
                })
              }
              placeholder="0"
              className={cn(
                "min-w-0 flex-1 border-0 bg-transparent p-0 text-4xl font-bold tabular-nums focus-visible:outline-none",
                AMOUNT_TONE_CLASS[amountTone],
                AMOUNT_PLACEHOLDER_TONE_CLASS[amountTone],
              )}
              aria-label={t("transactions.form.amount")}
            />
            <CurrencyField
              id="tx-currency"
              variant="inline"
              className="w-auto shrink-0"
              value={value.currency}
              onChange={(currency) =>
                // Cents the new currency does not have go with the old one.
                onChange({ currency, amount: limitDecimals(value.amount, currencyScale(currency)) })
              }
              exclude={currencyExclude}
              searchPlaceholder={t("common.search")}
              noResultsLabel={t("common.noResults")}
              aria-label={t("transactions.form.currency")}
            />
          </div>

          {/* A credit-line account only ever offers Gasto — a switch with one
            option is a control with nothing to choose, so it's dropped rather
            than shown disabled/single-pill. */}
          {typeSwitch}
        </>
      )}

      <div className="flex flex-col">
        {templateMode ? null : (
          <FormDateField
            id="tx-date"
            label={t("transactions.form.date")}
            value={value.date}
            onChange={(date) => onChange({ date })}
          />
        )}

        {/* Picked from the global catalogue — only the categories that fit this
            movement's type (a transfer is neither, so it gets every non-system
            one). A prepago has no category of its own (the server always labels
            it "Prepago tarjeta"), so the field would mislead. */}
        {isPrepay ? null : (
          <CategorySelectField
            newKind={isTransfer ? "BOTH" : type}
            id="tx-cat"
            label={t("transactions.form.category")}
            value={value.categoryId}
            onChange={(categoryId) => onChange({ categoryId })}
            placeholder={t("transactions.form.categoryEmpty")}
            options={[
              { value: "", label: t("recurring.form.noCategory") },
              ...optionsFor(isTransfer ? undefined : type, original?.categoryId),
            ]}
          />
        )}

        {/* Which recurring series this movement pays, if any — only an
            ordinary income/expense can be one (a transfer or a prepago never is).
            A finished series stays pickable: its past payments are exactly what
            gets linked to it. */}
        {isTransfer || isPrepay || !series || series.length === 0 ? null : (
          <FormSelectField
            id="tx-recurring"
            label={t("transactions.form.recurring")}
            value={value.recurringExpenseId}
            onChange={(recurringExpenseId) => onChange({ recurringExpenseId })}
            options={[
              { value: "", label: t("transactions.form.noRecurring") },
              ...series.map((r) => ({
                value: r.id,
                label:
                  r.status === "FINISHED" ? `${r.label} · ${t("recurring.finished")}` : r.label,
              })),
            ]}
          />
        )}

        {isTransfer ? (
          <TransferFields
            value={value}
            onChange={onChange}
            accounts={accountList}
            selectable={selectable}
            lockedFrom={accountLocked}
          />
        ) : (
          <>
            {accountLocked ? null : (
              <FormSelectField
                id="tx-acc"
                label={t("transactions.form.account")}
                value={value.bankAccountId}
                onChange={handleAccountChange}
                options={accountOptions}
                placeholder={t("transactions.form.selectAccount")}
              />
            )}

            {/* Only a credit account can receive an issuer charge, and declaring
                one drops the card field: no card made it. */}
            {isCreditLine && !isTransfer && !isPrepay && type === "EXPENSE" ? (
              <FormSwitchField
                label={t("transactions.form.financeCharge")}
                checked={value.financeCharge}
                onChange={(financeCharge) =>
                  onChange({ financeCharge, ...(financeCharge ? { cardId: "" } : {}) })
                }
              />
            ) : null}

            {/* Spec 019: a prepago needs where the money comes FROM (any of the
                user's own accounts with real cash) and, when known, what the
                period currently owes — the same figure `PayStatementPanel`
                already shows for a closed period, here for the OPEN one. */}
            {isPrepay ? (
              <>
                <FormSelectField
                  id="tx-prepay-from"
                  label={t("transactions.form.prepayFromAccount")}
                  value={value.prepayFromAccountId}
                  onChange={(prepayFromAccountId) => onChange({ prepayFromAccountId })}
                  options={prepaySourceOptions}
                  placeholder={t("transactions.form.selectAccount")}
                />
                <DetailRow
                  label={t("transactions.form.prepayCurrentlyOwed")}
                  value={
                    openStatement
                      ? formatMoney(openStatement.remainingAmount, {
                          currency: value.currency,
                          locale: i18n.language,
                        })
                      : "—"
                  }
                />
                <div className="flex flex-col gap-2 border-b border-border py-3">
                  <p className="text-sm text-muted-foreground">
                    {t("transactions.form.prepayTarget")}
                  </p>
                  <Segmented
                    aria-label={t("transactions.form.prepayTarget")}
                    value={value.prepayTarget}
                    onChange={(prepayTarget: TransactionFormValue["prepayTarget"]) =>
                      onChange({ prepayTarget })
                    }
                    className="w-full"
                    variant="neutral"
                    options={[
                      { value: "CURRENT", label: t("transactions.form.prepayTargetCurrent") },
                      { value: "NEXT", label: t("transactions.form.prepayTargetNext") },
                    ]}
                  />
                  <p className="text-xs text-muted-foreground">
                    {t(
                      value.prepayTarget === "NEXT"
                        ? "transactions.form.prepayTargetNextHint"
                        : "transactions.form.prepayTargetCurrentHint",
                    )}
                  </p>
                </div>
              </>
            ) : null}

            {showCard ? (
              <FormSelectField
                id="tx-card"
                label={t("transactions.form.card")}
                value={value.cardId}
                onChange={(cardId) => onChange({ cardId })}
                options={cardOptions}
                disabled={noCardsAvailable}
              />
            ) : null}
          </>
        )}

        {/* Informative: what the account looks like if this is saved — its cash
            balance, or its available credit when the movement draws on the pool.
            An em dash when neither can be stated: never a made-up figure.
            Prepay mode shows "lo que debe hoy" above instead — a projection
            here would need to reason about the pool shrinking, the opposite of
            what `projectedAfterSave` computes for an ordinary EXPENSE. */}
        {isPrepay || templateMode || inClosedStatement ? null : (
          <DetailRow
            label={
              projected?.kind === "credit"
                ? t("transactions.form.projectedCredit")
                : t("transactions.form.projectedBalance")
            }
            value={
              projected === null
                ? "—"
                : formatMoney(projected.amount, {
                    currency: selectedAccount?.currency ?? value.currency,
                    locale: i18n.language,
                  })
            }
          />
        )}
      </div>

      {noCardsAvailable ? (
        <p className="-mt-2 text-xs text-destructive">{t("transactions.form.noCardsHint")}</p>
      ) : null}

      {customFields}

      <FormMoreDetails
        defaultOpen={optionalDetails.some((field) => (value[field.key] as string).trim() !== "")}
        title={
          <>
            {t("transactions.form.moreDetails")}{" "}
            <span className="font-normal text-muted-foreground">
              · {t("transactions.form.optional")}
            </span>
          </>
        }
      >
        {optionalDetails.map((field) => (
          <FormTextField
            key={field.key}
            id={`tx-${field.key}`}
            label={field.label}
            value={value[field.key] as string}
            onChange={(v) => onChange({ [field.key]: v })}
            placeholder={field.placeholder}
            showEditIcon
          />
        ))}
      </FormMoreDetails>

      {/* A long free-text note is a paragraph, not a row value. */}
      <FormTextareaField
        id="tx-observation"
        label={t("transactions.form.observation")}
        value={value.observation}
        onChange={(observation) => onChange({ observation })}
        placeholder={t("transactions.form.observationEmpty")}
        showEditIcon
      />

      {attachments}
      {editing ? null : <div className="h-2" />}
    </div>
  );
}
