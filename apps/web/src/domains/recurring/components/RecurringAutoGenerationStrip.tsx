import { TriangleAlert, Zap } from "lucide-react";
import { useTranslation } from "react-i18next";

import type { recurring } from "@finance/contracts";

interface Props {
  /** The running series. */
  readonly active: recurring.RecurringExpense[];
}

/** How many running series record their own movement on each due date, and which ones couldn't
 * record the last one. */
export function RecurringAutoGenerationStrip({ active }: Props) {
  const { t } = useTranslation();
  if (active.length === 0) return null;
  const automatic = active.filter((r) => r.autoRecord);
  const failed = automatic.filter((r) => r.autoRecordError);
  const key = automatic.length === 0 ? "none" : automatic.length === active.length ? "all" : "some";

  return (
    <div className="flex flex-col gap-2 rounded-[9.6px] border border-border bg-card p-[12px_18px] text-[13px] text-muted-foreground">
      <span className="flex items-center gap-2">
        <Zap
          className={`h-[15px] w-[15px] shrink-0 ${automatic.length > 0 ? "text-success" : ""}`}
          aria-hidden
        />
        {t(`recurring.autoGeneration.${key}`, { count: automatic.length, total: active.length })}
      </span>
      {failed.map((r) => (
        <span key={r.id} className="flex items-center gap-2 text-warning">
          <TriangleAlert className="h-[15px] w-[15px] shrink-0" aria-hidden />
          {t("recurring.autoGeneration.failed", {
            name: r.label,
            reason: t(`errors.${r.autoRecordError}`),
          })}
        </span>
      ))}
    </div>
  );
}
