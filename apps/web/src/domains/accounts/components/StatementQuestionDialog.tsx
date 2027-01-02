import { useState } from "react";
import { useTranslation } from "react-i18next";

import type { transactions } from "@finance/contracts";
import { formatMoney } from "@finance/money";
import { cn } from "@finance/ui/src/shared/lib/cn";
import { Button } from "@finance/ui/src/shared/ui/button";
import { Modal } from "@finance/ui/src/shared/ui/overlay";

import type { useStatementQuestion } from "../hooks/useStatementQuestion";

type Question = transactions.StatementQuestion;

/**
 * "Did the bank charge it in this statement?" (spec 045), with what each answer changes. A JOIN is
 * a choice; a CHANGE — the movement is already in that statement — can only be confirmed, because
 * leaving the payment as it was would make it disagree with what it paid.
 */
export function StatementQuestionDialog({
  question: { pending, close },
  onDismiss,
}: Readonly<{
  question: ReturnType<typeof useStatementQuestion>;
  /** Closed without answering: nothing was saved. */
  onDismiss?: () => void;
}>) {
  if (!pending) return null;
  return (
    <Questions
      {...pending}
      onAnswered={close}
      onDismiss={() => {
        close();
        onDismiss?.();
      }}
    />
  );
}

function Questions({
  questions,
  resend,
  onAnswered,
  onDismiss,
}: Readonly<
  NonNullable<ReturnType<typeof useStatementQuestion>["pending"]> & {
    onAnswered: () => void;
    onDismiss: () => void;
  }
>) {
  const { t } = useTranslation();
  // Only what leaves no choice starts answered.
  const [included, setIncluded] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(
      questions
        .filter((q) => q.kind === "CHANGE" || q.blocked)
        .map((q) => [q.statementId, q.kind === "CHANGE"]),
    ),
  );
  const onlyConfirms = questions.every((q) => q.kind === "CHANGE");
  const impossible = questions.some((q) => q.kind === "CHANGE" && q.blocked);
  const answered = questions.every((q) => q.statementId in included);

  return (
    <Modal
      open
      onOpenChange={(open) => !open && onDismiss()}
      title={t(onlyConfirms ? "accounts.question.changeTitle" : "accounts.question.joinTitle")}
      description={t(
        onlyConfirms ? "accounts.question.changeIntro" : "accounts.question.joinIntro",
      )}
      className="max-w-md"
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="outline" size="sm" onClick={onDismiss}>
            {t(onlyConfirms ? "accounts.question.keep" : "accounts.question.back")}
          </Button>
          {impossible ? null : (
            <Button
              size="sm"
              disabled={!answered}
              onClick={() => {
                onAnswered();
                resend(
                  questions.map((q) => ({
                    statementId: q.statementId,
                    include: included[q.statementId]!,
                    expectedTotal: q.newTotal,
                  })),
                );
              }}
            >
              {t(onlyConfirms ? "accounts.question.correct" : "accounts.question.save")}
            </Button>
          )}
        </div>
      }
    >
      <div className="flex flex-col gap-5 pb-4">
        {questions.map((q) => (
          <QuestionBlock
            key={q.statementId}
            question={q}
            included={included[q.statementId]}
            onChoose={(include) => setIncluded((prev) => ({ ...prev, [q.statementId]: include }))}
          />
        ))}
      </div>
    </Modal>
  );
}

function QuestionBlock({
  question: q,
  included,
  onChoose,
}: Readonly<{
  question: Question;
  included: boolean | undefined;
  onChoose: (include: boolean) => void;
}>) {
  const { t, i18n } = useTranslation();
  const money = (v: string) => formatMoney(v, { locale: i18n.language, currency: q.currency });
  const day = (iso: string) =>
    new Date(iso).toLocaleDateString(i18n.language, {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  const period = t("accounts.question.period", { from: day(q.periodStart), to: day(q.closedAt) });
  const effect = q.blocked
    ? t(`errors.${q.blocked}`, { defaultValue: t("errors.INTERNAL_ERROR") })
    : t(`accounts.question.effect.${q.foreign && q.settled === "FULL" ? "FOREIGN" : q.settled}`, {
        before: money(q.currentTotal),
        after: money(q.newTotal),
      });

  if (q.kind === "CHANGE") {
    return (
      <div className="flex flex-col gap-1 rounded-xl border bg-muted/40 p-3 text-sm">
        <span className="font-medium">{period}</span>
        <span className={q.blocked ? "text-destructive" : "text-muted-foreground"}>{effect}</span>
      </div>
    );
  }
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 text-sm font-medium">{period}</legend>
      <Option
        name={q.statementId}
        label={t("accounts.question.charged")}
        hint={effect}
        checked={included === true}
        disabled={q.blocked !== null}
        onChoose={() => onChoose(true)}
      />
      <Option
        name={q.statementId}
        label={t("accounts.question.next")}
        hint={t("accounts.question.nextHint")}
        checked={included === false}
        onChoose={() => onChoose(false)}
      />
    </fieldset>
  );
}

function Option({
  name,
  label,
  hint,
  checked,
  disabled = false,
  onChoose,
}: Readonly<{
  name: string;
  label: string;
  hint: string;
  checked: boolean;
  disabled?: boolean;
  onChoose: () => void;
}>) {
  return (
    <label
      className={cn(
        "flex cursor-pointer items-start gap-3 rounded-xl border p-3 text-sm transition-colors",
        checked ? "border-primary bg-primary/10" : "hover:bg-muted/40",
        disabled && "cursor-not-allowed opacity-60",
      )}
    >
      <input
        type="radio"
        name={name}
        checked={checked}
        disabled={disabled}
        onChange={onChoose}
        className="mt-0.5 h-4 w-4 shrink-0 accent-primary"
      />
      <span className="flex flex-col gap-0.5">
        <span className="font-medium">{label}</span>
        <span className="text-muted-foreground">{hint}</span>
      </span>
    </label>
  );
}
