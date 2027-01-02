import { useTranslation } from "react-i18next";

import type { AttentionItem } from "../lib/metrics";
import { useDueLabel } from "./useDueLabel";

/** What an urgent item is called and why it needs attention — the same words on the Panel, in the
 * navigation and in the palette. */
export function useAttentionText() {
  const { t } = useTranslation();
  const dueLabel = useDueLabel();
  return {
    title: (item: AttentionItem) =>
      item.kind === "statement"
        ? t("dashboard.attention.statement", { account: item.label })
        : item.label,
    reason: (item: AttentionItem, now: Date) => {
      if (item.kind === "overdrawn") return t("dashboard.attention.overdrawn");
      if (item.autoPayFailed) return t("accounts.autoPay.failedShort");
      return dueLabel(item.date, now);
    },
  };
}
