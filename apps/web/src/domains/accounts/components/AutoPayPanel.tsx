import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import { failureCode } from "@finance/client";
import type { accounts } from "@finance/contracts";
import { formatMoney } from "@finance/money";
import { Button } from "@finance/ui/src/shared/ui/button";
import { FormSurface } from "@finance/ui/src/shared/ui/overlay";

import { FormNotice, FormSelectField } from "../../../shared/ui/form";
import { useAccountMutations, useAccounts } from "../hooks/useAccounts";
import { autoPayPreview, autoPaySources } from "../lib/autoPay";

/**
 * "Se paga sola" (spec 045): which account the card's statements are paid from on their due date.
 * Mounted on each open, so it starts from what is saved.
 */
export function AutoPayPanel({
  account,
  statements,
  onClose,
}: Readonly<{
  account: accounts.BankAccount;
  statements: readonly accounts.CreditStatement[];
  onClose: () => void;
}>) {
  const { t, i18n } = useTranslation();
  const { data: all } = useAccounts();
  const { setAutoPay } = useAccountMutations();
  const active = (account.autoPay ?? null) !== null;
  const saved = account.autoPay?.fromAccountId ?? "";
  const sources = autoPaySources(account, all ?? []);
  const [chosen, setChosen] = useState(saved);
  // A source deactivated since then is no longer one to offer.
  const fromAccountId = sources.some((a) => a.id === chosen) ? chosen : "";
  const { next, overdue } = autoPayPreview(account, statements);

  const money = (v: string) =>
    formatMoney(v, { locale: i18n.language, currency: account.currency });
  const day = (iso: string) =>
    new Date(iso).toLocaleDateString(i18n.language, { day: "numeric", month: "long" });

  function save(body: accounts.SetAutoPay) {
    setAutoPay.mutate(
      { id: account.id, body },
      {
        onSuccess: () => {
          toast.success(t(body.enabled ? "accounts.autoPay.saved" : "accounts.autoPay.turnedOff"));
          onClose();
        },
        onError: (e) =>
          toast.error(t(`errors.${failureCode(e)}`, { defaultValue: t("errors.INTERNAL_ERROR") })),
      },
    );
  }

  return (
    <FormSurface
      open
      onOpenChange={(open) => !open && onClose()}
      mode="edit"
      title={t("accounts.autoPay.title")}
      description={t("accounts.autoPay.description")}
      submitLabel={active ? undefined : t("accounts.autoPay.turnOn")}
      canSubmit={fromAccountId !== "" && fromAccountId !== saved}
      submitting={setAutoPay.isPending}
      onSubmit={() => save({ enabled: true, fromAccountId })}
    >
      <div className="flex flex-col gap-4 pb-4">
        {sources.length > 0 || !all ? (
          <FormSelectField
            id="autopay-from"
            label={t("accounts.detail.payFromAccount")}
            value={fromAccountId}
            onChange={setChosen}
            placeholder={t("accounts.detail.payFromAccountPlaceholder")}
            options={sources.map((a) => ({
              value: a.id,
              label: `${a.name} — ${money(a.currentBalance)}`,
            }))}
          />
        ) : (
          <FormNotice tone="warning">
            {t("accounts.autoPay.noSources", { currency: account.currency })}
          </FormNotice>
        )}
        <p className="text-sm text-muted-foreground">
          {next
            ? t("accounts.autoPay.next", {
                amount: money(next.remainingAmount),
                date: day(next.dueDate!),
              })
            : t("accounts.autoPay.nextNone")}
        </p>
        {!active && overdue.length > 0 ? (
          <FormNotice tone="warning">
            {t("accounts.autoPay.overdue", {
              count: overdue.length,
              list: overdue
                .map((s) => `${money(s.remainingAmount)} (${day(s.dueDate!)})`)
                .join(", "),
            })}
          </FormNotice>
        ) : null}
        {/* In the body: a phone's footer only has room for the save button. */}
        {active ? (
          <Button
            variant="outline"
            size="sm"
            className="self-start"
            disabled={setAutoPay.isPending}
            onClick={() => save({ enabled: false })}
          >
            {t("accounts.autoPay.turnOff")}
          </Button>
        ) : null}
      </div>
    </FormSurface>
  );
}
