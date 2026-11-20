import { useId, useState } from "react";
import { ImagePlus } from "lucide-react";
import { useTranslation } from "react-i18next";

import { support } from "@finance/contracts";
import { ApiRequestError } from "@finance/client";
import { withBrand } from "@finance/ui/src/shared/lib/brand";
import { Button } from "@finance/ui/src/shared/ui/button";
import { FormNotice } from "@finance/ui/src/shared/ui/form/FormNotice";
import { Input } from "@finance/ui/src/shared/ui/input";

import { Label } from "../../../shared/ui/label";
import { Select } from "../../../shared/ui/select";
import { Textarea } from "../../../shared/ui/textarea";
import { useSupportMutations } from "../hooks/useSupportMessages";
import { areaForSection } from "../lib/appAreas";
import type { SupportPrefill } from "../lib/supportLinks";
import { AreaPicker } from "./AreaPicker";

interface Props {
  /** What `/support` opened with ("Reportar este error"): the type and the failure. */
  prefill?: SupportPrefill | null;
  /** Where in the app the person was (`sectionOf`): the area tree starts there. */
  section: string;
  /** The published version the app knows (`v1.N`), or null. */
  appVersion: string | null;
  /** The current session's device label, as Perfil → Sesiones shows it; null while unknown. */
  browser: string | null;
  onSent: (message: support.SupportMessage) => void;
}

/** "20 nov, 12:00" in the person's language and zone: when they can write again. */
function formatRetry(iso: string, language: string): string {
  return new Intl.DateTimeFormat(language.startsWith("en") ? "en-US" : "es-CL", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

/**
 * The message to the team (specs/042 FR-003..FR-007, FR-014): type, subject, message, the
 * technical data that will be sent (shown, and removable — never amounts) and the screenshot slot
 * marked "Próximamente". A failed send keeps everything written (FR edge cases).
 */
export function SupportForm({ prefill, section, appVersion, browser, onSent }: Readonly<Props>) {
  const { t, i18n } = useTranslation();
  const ids = useId();
  const { send } = useSupportMutations();
  const [type, setType] = useState<support.SupportMessageType>(prefill?.type ?? "SUPPORT");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [includeTechnical, setIncludeTechnical] = useState(true);
  // The part of the app it is about, picked from the tree; starts at the screen they came from.
  const [area, setArea] = useState(() => areaForSection(prefill?.section ?? section));
  const [error, setError] = useState<string | null>(null);

  const isProduct = support.messageClass(type) === "PRODUCT";
  const reported = prefill?.error;
  const canSend = subject.trim() !== "" && body.trim() !== "" && !send.isPending;

  const showError = (err: unknown) => {
    if (err instanceof ApiRequestError && err.code === "SUPPORT_MESSAGE_LIMIT_REACHED") {
      const retryAt = err.details?.retryAt;
      setError(
        typeof retryAt === "string"
          ? t("support.form.limitUntil", {
              count: support.SUPPORT_DAILY_LIMIT,
              date: formatRetry(retryAt, i18n.language),
            })
          : t("errors.SUPPORT_MESSAGE_LIMIT_REACHED"),
      );
      return;
    }
    const code = err instanceof ApiRequestError ? err.code : "INTERNAL_ERROR";
    setError(i18n.exists(`errors.${code}`) ? t(`errors.${code}`) : t("errors.INTERNAL_ERROR"));
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!canSend) return;
    setError(null);
    const request: support.CreateSupportMessageRequest = {
      type,
      subject: subject.trim(),
      body: body.trim(),
      technical: includeTechnical
        ? { section: area, appVersion, ...(reported ? { error: reported } : {}) }
        : null,
    };
    try {
      const message = await send.mutateAsync(request);
      setSubject("");
      setBody("");
      onSent(message);
    } catch (err) {
      // What was written stays: the person fixes the cause and sends again.
      showError(err);
    }
  };

  const typeOptions = support.supportMessageType.options.map((value) => ({
    value,
    label: t(`support.types.${value}`),
  }));

  return (
    <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-5" noValidate>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${ids}-type`}>{t("support.form.type")}</Label>
        <Select
          id={`${ids}-type`}
          value={type}
          onChange={(e) => setType(e.target.value as support.SupportMessageType)}
          options={typeOptions}
        />
      </div>

      {isProduct ? <FormNotice>{withBrand(t("support.form.productNotice"))}</FormNotice> : null}

      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${ids}-subject`}>{t("support.form.subject")}</Label>
        <Input
          id={`${ids}-subject`}
          value={subject}
          maxLength={support.SUPPORT_SUBJECT_MAX}
          placeholder={t("support.form.subjectPlaceholder")}
          onChange={(e) => setSubject(e.target.value)}
        />
        <span className="text-xs text-muted-foreground">
          {t("support.form.remaining", { count: support.SUPPORT_SUBJECT_MAX - subject.length })}
        </span>
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${ids}-body`}>{t("support.form.body")}</Label>
        <Textarea
          id={`${ids}-body`}
          value={body}
          rows={7}
          maxLength={support.SUPPORT_BODY_MAX}
          placeholder={t("support.form.bodyPlaceholder")}
          onChange={(e) => setBody(e.target.value)}
        />
        <span className="flex flex-wrap justify-between gap-2 text-xs text-muted-foreground">
          <span>{t("support.form.noFinancialHint")}</span>
          <span>
            {t("support.form.remaining", { count: support.SUPPORT_BODY_MAX - body.length })}
          </span>
        </span>
      </div>

      <fieldset className="flex flex-col gap-3 rounded-xl border p-4">
        <legend className="px-1 text-sm font-semibold">{t("support.form.technicalTitle")}</legend>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            className="h-4 w-4 accent-[hsl(var(--primary))]"
            checked={includeTechnical}
            onChange={(e) => setIncludeTechnical(e.target.checked)}
          />
          {t("support.form.technicalInclude")}
        </label>
        <p className="text-xs text-muted-foreground">{t("support.form.technicalHint")}</p>
        <div
          className={
            includeTechnical ? "flex flex-col gap-1.5" : "flex flex-col gap-1.5 opacity-50"
          }
        >
          <Label htmlFor={`${ids}-area`}>{t("support.form.area")}</Label>
          <AreaPicker
            id={`${ids}-area`}
            describedBy={`${ids}-area-hint`}
            value={area}
            onChange={setArea}
            disabled={!includeTechnical}
          />
          <span id={`${ids}-area-hint`} className="text-xs text-muted-foreground">
            {t("support.form.areaHint")}
          </span>
        </div>
        <dl
          className={
            includeTechnical
              ? "grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 text-sm"
              : "grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 text-sm opacity-50 line-through"
          }
        >
          <dt className="text-muted-foreground">{t("support.form.version")}</dt>
          <dd>{appVersion ?? t("support.form.notAvailable")}</dd>
          <dt className="text-muted-foreground">{t("support.form.browser")}</dt>
          <dd>{browser ?? t("support.form.notAvailable")}</dd>
          {reported ? (
            <>
              <dt className="text-muted-foreground">{t("support.form.errorKind")}</dt>
              <dd>{t(`support.form.errorKinds.${reported.kind}`)}</dd>
              {reported.code ? (
                <>
                  <dt className="text-muted-foreground">{t("support.form.errorCode")}</dt>
                  <dd className="font-mono text-xs leading-5">{reported.code}</dd>
                </>
              ) : null}
            </>
          ) : null}
        </dl>
      </fieldset>

      <div
        aria-disabled="true"
        className="flex items-center gap-3 rounded-xl border border-dashed p-4 text-sm text-muted-foreground"
      >
        <ImagePlus className="h-5 w-5 shrink-0" aria-hidden />
        <span className="flex-1">{t("support.form.screenshot")}</span>
        <span className="rounded-full bg-chip px-2 py-0.5 text-xs font-medium">
          {t("support.form.screenshotSoon")}
        </span>
      </div>

      {error ? <FormNotice tone="warning">{error}</FormNotice> : null}

      <div className="flex justify-end">
        <Button type="submit" disabled={!canSend}>
          {send.isPending ? t("support.form.submitting") : t("support.form.submit")}
        </Button>
      </div>
    </form>
  );
}
