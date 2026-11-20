import { useState } from "react";
import { ArrowLeft } from "lucide-react";
import { useTranslation } from "react-i18next";

import type { support } from "@finance/contracts";
import { cn } from "@finance/ui/src/shared/lib/cn";
import { Button } from "@finance/ui/src/shared/ui/button";
import { ConfirmModal } from "@finance/ui/src/shared/ui/overlay";

import { Badge } from "../../../shared/ui/badge";
import { areaTrail } from "../lib/appAreas";
import { AreaBreadcrumb } from "./AreaPicker";

const STATUS_VARIANT: Record<support.SupportMessageStatus, "neutral" | "info" | "success"> = {
  RECEIVED: "neutral",
  IN_REVIEW: "info",
  ANSWERED: "success",
};

function formatDay(iso: string, language: string): string {
  return new Intl.DateTimeFormat(language.startsWith("en") ? "en-US" : "es-CL", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(iso));
}

export function StatusBadge({ status }: Readonly<{ status: support.SupportMessageStatus }>) {
  const { t } = useTranslation();
  return <Badge variant={STATUS_VARIANT[status]}>{t(`support.status.${status}`)}</Badge>;
}

/** "Mis mensajes" (FR-011): newest first, type · date · status; empty state invites to write. */
export function SupportMessageList({
  messages,
  selectedId,
  onSelect,
}: Readonly<{
  messages: support.SupportMessage[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}>) {
  const { t, i18n } = useTranslation();
  if (messages.length === 0) {
    return (
      <p className="py-6 text-center text-sm text-muted-foreground">{t("support.mine.empty")}</p>
    );
  }
  return (
    <ul className="flex flex-col gap-2" aria-label={t("support.mine.listLabel")}>
      {messages.map((m) => (
        <li key={m.id}>
          <button
            type="button"
            onClick={() => onSelect(m.id)}
            aria-pressed={m.id === selectedId}
            className={cn(
              "flex w-full flex-col gap-1 rounded-xl border px-4 py-3 text-left transition-colors",
              m.id === selectedId ? "border-primary/50 bg-surface2" : "bg-card hover:bg-surface2",
            )}
          >
            <span className="flex items-center justify-between gap-2">
              <span className="truncate text-sm font-medium">{m.subject}</span>
              <StatusBadge status={m.status} />
            </span>
            <span className="text-xs text-muted-foreground">
              {t(`support.types.${m.type}`)} · {formatDay(m.createdAt, i18n.language)}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

/** One message: what was written, the technical data sent, and deleting it (FR-020). */
export function SupportMessageDetail({
  message,
  deleting,
  onDelete,
  onBack,
}: Readonly<{
  message: support.SupportMessage;
  deleting: boolean;
  onDelete: () => void;
  onBack?: () => void;
}>) {
  const { t, i18n } = useTranslation();
  const [confirming, setConfirming] = useState(false);
  const product = message.class === "PRODUCT";
  const tech = message.technical;

  return (
    <article className="flex flex-col gap-4">
      {onBack ? (
        <button
          type="button"
          onClick={onBack}
          className="flex items-center gap-1 self-start text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden />
          {t("support.detail.back")}
        </button>
      ) : null}
      <header className="flex flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-muted-foreground">
            {t(`support.types.${message.type}`)}
          </span>
          <StatusBadge status={message.status} />
        </div>
        <h2 className="text-xl font-semibold">{message.subject}</h2>
        <p className="text-xs text-muted-foreground">
          {t("support.mine.sentOn", { date: formatDay(message.createdAt, i18n.language) })}
          {message.answeredAt
            ? ` · ${t("support.mine.answeredOn", { date: formatDay(message.answeredAt, i18n.language) })}`
            : ""}
        </p>
      </header>
      <p className="whitespace-pre-wrap text-sm leading-relaxed">{message.body}</p>
      <section className="rounded-xl bg-surface2 p-4 text-sm">
        <h3 className="mb-2 font-semibold">
          {tech ? t("support.detail.technical") : t("support.detail.noTechnical")}
        </h3>
        {tech ? (
          <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1">
            {tech.section ? (
              <>
                <dt className="text-muted-foreground">{t("support.form.area")}</dt>
                <dd>
                  {areaTrail(tech.section) ? (
                    <AreaBreadcrumb path={tech.section} />
                  ) : (
                    <span className="font-mono text-xs leading-5">{tech.section}</span>
                  )}
                </dd>
              </>
            ) : null}
            {tech.appVersion ? (
              <>
                <dt className="text-muted-foreground">{t("support.form.version")}</dt>
                <dd>{tech.appVersion}</dd>
              </>
            ) : null}
            {tech.browser ? (
              <>
                <dt className="text-muted-foreground">{t("support.form.browser")}</dt>
                <dd>{tech.browser}</dd>
              </>
            ) : null}
            {tech.errorKind ? (
              <>
                <dt className="text-muted-foreground">{t("support.form.errorKind")}</dt>
                <dd>
                  {t(`support.form.errorKinds.${tech.errorKind}`)}
                  {tech.errorCode ? ` (${tech.errorCode})` : ""}
                </dd>
              </>
            ) : null}
          </dl>
        ) : null}
      </section>
      <div>
        <Button variant="outline" onClick={() => setConfirming(true)} disabled={deleting}>
          {t("support.detail.delete")}
        </Button>
      </div>
      <ConfirmModal
        open={confirming}
        onOpenChange={setConfirming}
        onConfirm={() => {
          setConfirming(false);
          onDelete();
        }}
        loading={deleting}
        title={product ? t("support.delete.titleProduct") : t("support.delete.titleHelp")}
        description={
          product ? t("support.delete.descriptionProduct") : t("support.delete.descriptionHelp")
        }
        confirmLabel={t("support.delete.confirm")}
      />
    </article>
  );
}
