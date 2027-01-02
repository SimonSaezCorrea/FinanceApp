import { ArrowLeftRight, Banknote, CopyPlus, type LucideIcon, Plus, Upload } from "lucide-react";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";

import { useAttentionText } from "../../domains/dashboard/hooks/useAttentionText";
import type { AttentionItem } from "../../domains/dashboard/lib/metrics";

export type NewMovementMode = "EXPENSE" | "TRANSFER";

export interface NavAction {
  id: "movement" | "transfer" | "payStatement" | "import" | "fromTemplate";
  label: string;
  /** One line under the label: what it does, or what's due. */
  hint: string;
  /** The letter that runs it while the "Nuevo" menu is open. */
  shortcut: string;
  icon: LucideIcon;
  /** Something is due: drawn in the warm colour. */
  urgent: boolean;
  keywords: string;
  run: () => void;
}

/**
 * The "Nuevo" actions: what the person records, wherever they are. Shared by the sidebar's menu,
 * the phone's "+" sheet and the command palette, so the three never offer different things.
 */
export function useNavActions(
  attention: AttentionItem[],
  openNew: (mode: NewMovementMode) => void,
): NavAction[] {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const attentionText = useAttentionText();

  return useMemo(() => {
    const now = new Date();
    const statement = attention.find((i) => i.kind === "statement") ?? null;
    return [
      {
        id: "movement",
        label: t("nav.actions.movement"),
        hint: t("nav.actions.movementHint"),
        shortcut: "N",
        icon: Plus,
        urgent: false,
        keywords: "gasto ingreso expense income",
        run: () => openNew("EXPENSE"),
      },
      {
        id: "transfer",
        label: t("nav.actions.transfer"),
        hint: t("nav.actions.transferHint"),
        shortcut: "T",
        icon: ArrowLeftRight,
        urgent: false,
        keywords: "traspaso transferencia transfer",
        run: () => openNew("TRANSFER"),
      },
      {
        id: "payStatement",
        label: t("nav.actions.payStatement"),
        hint: statement
          ? `${statement.label} · ${attentionText.reason(statement, now)}`
          : t("nav.actions.payStatementHint"),
        shortcut: "P",
        icon: Banknote,
        urgent: statement !== null,
        keywords: "pagar tarjeta credito card pay",
        run: () => navigate(statement ? statement.href : "/accounts"),
      },
      {
        id: "import",
        label: t("nav.actions.import"),
        hint: t("nav.actions.importHint"),
        shortcut: "I",
        icon: Upload,
        urgent: false,
        keywords: "importar cartola excel csv import",
        run: () => navigate("/import"),
      },
      {
        id: "fromTemplate",
        label: t("nav.actions.fromTemplate"),
        hint: t("nav.actions.fromTemplateHint"),
        shortcut: "L",
        icon: CopyPlus,
        urgent: false,
        keywords: "plantilla template",
        run: () => navigate("/templates"),
      },
    ];
  }, [attention, openNew, navigate, t, attentionText]);
}
