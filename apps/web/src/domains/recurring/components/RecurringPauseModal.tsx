import { Pause } from "lucide-react";
import { useTranslation } from "react-i18next";

import { Button } from "@finance/ui/src/shared/ui/button";
import { Modal } from "@finance/ui/src/shared/ui/overlay";

interface Props {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly name: string;
  /** `false` = pausing (currently active), `true` = reactivating (currently paused). */
  readonly resume: boolean;
  readonly onConfirm: () => void;
  readonly submitting?: boolean;
}

/** Pause/reactivate always go through this confirmation, never a direct click on the row's
 * button. It takes effect today: dates that go by while paused are never recorded later. */
export function RecurringPauseModal({
  open,
  onOpenChange,
  name,
  resume,
  onConfirm,
  submitting,
}: Props) {
  const { t } = useTranslation();

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      className="max-w-[440px]"
      title={
        <span className="flex items-center gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-warning/15 text-warning">
            <Pause className="h-4 w-4" aria-hidden />
          </span>
          {t(resume ? "recurring.pause.titleResume" : "recurring.pause.titlePause", { name })}
        </span>
      }
      description={t(resume ? "recurring.pause.bodyResume" : "recurring.pause.bodyPause")}
    >
      <div className="flex justify-end gap-2">
        <Button variant="outline" onClick={() => onOpenChange(false)} disabled={submitting}>
          {t("common.cancel")}
        </Button>
        <Button
          variant={resume ? "accent" : "outline"}
          onClick={onConfirm}
          disabled={submitting}
          className={resume ? undefined : "text-warning hover:bg-warning/10 hover:text-warning"}
        >
          {t(resume ? "recurring.actions.resume" : "recurring.actions.pause")}
        </Button>
      </div>
    </Modal>
  );
}
