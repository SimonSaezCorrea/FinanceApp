import { useTranslation } from "react-i18next";

const DAY_MS = 86_400_000;

/** "Vence hoy" / "mañana" / "el viernes 9" / "Venció el lunes 5", in calendar days. */
export function useDueLabel() {
  const { t, i18n } = useTranslation();
  return (date: string, now: Date) => {
    const due = new Date(date);
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const day = new Date(due.getFullYear(), due.getMonth(), due.getDate()).getTime();
    const diff = Math.round((day - today) / DAY_MS);
    // "el viernes 10" is ambiguous once the date isn't in the current month: name the month then.
    const sameMonth = due.getMonth() === now.getMonth() && due.getFullYear() === now.getFullYear();
    // Within this month the weekday helps ("el viernes 9"); further away, the date alone is
    // shorter and clearer ("el 3 de agosto").
    const pretty = due.toLocaleDateString(
      i18n.language,
      sameMonth ? { weekday: "long", day: "numeric" } : { day: "numeric", month: "long" },
    );
    if (diff < 0) return t("dashboard.attention.overdueOn", { date: pretty });
    if (diff === 0) return t("dashboard.attention.dueToday");
    if (diff === 1) return t("dashboard.attention.dueTomorrow");
    return t("dashboard.attention.dueOn", { date: pretty });
  };
}
