import { useState } from "react";
import { Check, ThumbsDown, ThumbsUp } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";

import type { HelpSectionId } from "@finance/help";
import { buttonClasses } from "@finance/ui/src/shared/ui/button-classes";

const KEY = "finance.help.feedback";

function read(): Record<string, "yes" | "no"> {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "{}") as Record<string, "yes" | "no">;
  } catch {
    return {};
  }
}

/**
 * "¿Te sirvió?" at the end of a guide. A "no" leads to the support form with the guide's address
 * as the section; a "yes" is only remembered on this device (nothing is sent anywhere).
 */
export function HelpFeedback({ section }: Readonly<{ section: HelpSectionId }>) {
  const { t } = useTranslation();
  const [answer, setAnswer] = useState<"yes" | "no" | undefined>(() => read()[section]);

  const choose = (value: "yes" | "no") => {
    setAnswer(value);
    try {
      localStorage.setItem(KEY, JSON.stringify({ ...read(), [section]: value }));
    } catch {
      /* private mode: the answer just isn't remembered */
    }
  };

  const params = new URLSearchParams({
    nuevo: "1",
    tipo: "ADVICE",
    seccion: `/help/${section}`,
  });

  return (
    <div
      className="flex flex-col gap-3 rounded-xl border p-4"
      role="group"
      aria-label={t("help.feedback.question")}
    >
      <p className="text-sm font-medium">{t("help.feedback.question")}</p>
      {answer === undefined ? (
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => choose("yes")}
            className={buttonClasses({ variant: "outline", className: "min-h-11 gap-2" })}
          >
            <ThumbsUp className="h-4 w-4" aria-hidden />
            {t("help.feedback.yes")}
          </button>
          <button
            type="button"
            onClick={() => choose("no")}
            className={buttonClasses({ variant: "outline", className: "min-h-11 gap-2" })}
          >
            <ThumbsDown className="h-4 w-4" aria-hidden />
            {t("help.feedback.no")}
          </button>
        </div>
      ) : answer === "yes" ? (
        <p className="flex items-center gap-2 text-sm text-muted-foreground" role="status">
          <Check className="h-4 w-4 text-success" aria-hidden />
          {t("help.feedback.thanks")}
        </p>
      ) : (
        <div className="flex flex-col items-start gap-2" role="status">
          <p className="text-sm text-muted-foreground">{t("help.feedback.improve")}</p>
          <Link
            to={`/support?${params.toString()}`}
            className={buttonClasses({ className: "min-h-11" })}
          >
            {t("help.feedback.tell")}
          </Link>
        </div>
      )}
    </div>
  );
}
