import { useEffect, useState } from "react";
import { CheckCircle2, Plus } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link, useSearchParams } from "react-router";
import { toast } from "sonner";

import type { support } from "@finance/contracts";
import { latestVersion } from "@finance/release-notes/src/lazy";
import { withBrand } from "@finance/ui/src/shared/lib/brand";
import { Button } from "@finance/ui/src/shared/ui/button";

import { useAuth } from "../../auth/hooks/useAuth";
import { useSessionsQuery } from "../../profile/hooks/useProfile";
import { SUPPORT_PANES_MIN_WIDTH, useElementWidth } from "../../../shared/lib/useElementWidth";
import { PageHeader } from "../../../shared/ui/page-header";
import { Skeleton } from "../../../shared/ui/skeleton";
import { ErrorState } from "../../../shared/ui/states";
import { SupportForm } from "../components/SupportForm";
import { SupportMessageDetail, SupportMessageList } from "../components/SupportMessages";
import { useSupportMessages, useSupportMutations } from "../hooks/useSupportMessages";
import { lastSection } from "../lib/lastSection";
import { SUPPORT_PREFILL_PARAMS, prefillFromParams } from "../lib/supportLinks";

type View =
  | { kind: "new" }
  | { kind: "sent"; message: support.SupportMessage }
  | { kind: "detail"; id: string };

/**
 * Ayuda y sugerencias (specs/042): the form to write to the team beside "Mis mensajes" (one column
 * below `SUPPORT_PANES_MIN_WIDTH` of the page itself). Opened from an error, the address carries
 * the type and the failure once (`?nuevo=1&tipo=…`), read on arrival and then dropped.
 */
export function SupportRoute() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const [prefill] = useState(() => prefillFromParams(params));
  const [section] = useState(() => prefill?.section ?? lastSection());
  const [view, setView] = useState<View>({ kind: "new" });
  const [formKey, setFormKey] = useState(0);
  const [ref, width] = useElementWidth();
  const wide = width !== null && width >= SUPPORT_PANES_MIN_WIDTH;

  const messages = useSupportMessages();
  const sessions = useSessionsQuery();
  const { remove } = useSupportMutations();
  const latest = latestVersion();
  const browser = sessions.data?.find((s) => s.isCurrent)?.deviceLabel ?? null;

  useEffect(() => {
    if (!SUPPORT_PREFILL_PARAMS.some((key) => params.has(key))) return;
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        for (const key of SUPPORT_PREFILL_PARAMS) next.delete(key);
        return next;
      },
      { replace: true },
    );
  }, [params, setParams]);

  const list = messages.isError ? [] : (messages.data?.items ?? []);
  const selected = view.kind === "detail" ? list.find((m) => m.id === view.id) : undefined;

  const startNew = () => {
    setFormKey((k) => k + 1);
    setView({ kind: "new" });
  };

  const main = (() => {
    if (view.kind === "sent") {
      return (
        <div className="flex flex-col items-start gap-3 rounded-2xl border bg-card p-6">
          <CheckCircle2 className="h-8 w-8 text-success" aria-hidden />
          <h2 className="text-xl font-semibold">{t("support.sent.title")}</h2>
          <p className="text-sm text-muted-foreground">
            {user?.email && user.emailVerified
              ? t("support.sent.body", { email: user.email })
              : t("support.sent.bodyNoEmail")}
          </p>
          <Button variant="outline" onClick={startNew}>
            {t("support.sent.another")}
          </Button>
        </div>
      );
    }
    if (view.kind === "detail" && selected) {
      return (
        <div className="rounded-2xl border bg-card p-5 sm:p-6">
          <SupportMessageDetail
            message={selected}
            deleting={remove.isPending}
            onBack={wide ? undefined : startNew}
            onDelete={() =>
              remove.mutate(selected.id, {
                onSuccess: () => {
                  toast.success(t("support.delete.done"));
                  startNew();
                },
                onError: () => toast.error(t("errors.INTERNAL_ERROR")),
              })
            }
          />
        </div>
      );
    }
    return (
      <div className="rounded-2xl border bg-card p-5 sm:p-6">
        <SupportForm
          key={formKey}
          prefill={formKey === 0 ? prefill : null}
          section={section}
          appVersion={latest ? `v${latest}` : null}
          browser={browser}
          onSent={(message) => setView({ kind: "sent", message })}
        />
      </div>
    );
  })();

  const mine = (
    <section className="flex flex-col gap-3" aria-labelledby="support-mine-title">
      <div className="flex items-center justify-between gap-2">
        <h2 id="support-mine-title" className="text-sm font-semibold">
          {t("support.mine.title")}
        </h2>
        {view.kind !== "new" ? (
          <Button variant="ghost" size="sm" onClick={startNew} className="gap-1">
            <Plus className="h-4 w-4" aria-hidden />
            {t("support.newMessage")}
          </Button>
        ) : null}
      </div>
      {messages.isPending ? (
        <div className="flex flex-col gap-2" aria-hidden>
          <Skeleton className="h-16 w-full rounded-xl" />
          <Skeleton className="h-16 w-full rounded-xl" />
        </div>
      ) : messages.isError ? (
        <ErrorState inline error={messages.error} onRetry={() => void messages.refetch()} />
      ) : (
        <SupportMessageList
          messages={list}
          selectedId={view.kind === "detail" ? view.id : null}
          onSelect={(id) => setView({ kind: "detail", id })}
        />
      )}
    </section>
  );

  return (
    <div ref={ref} className="mx-auto flex w-full max-w-5xl flex-col gap-6">
      <PageHeader
        help="support"
        title={t("support.title")}
        description={withBrand(t("support.subtitle"))}
      />
      <Link
        to="/help"
        className="-mt-3 self-start text-sm text-primary underline-offset-4 hover:underline"
      >
        {withBrand(t("support.helpLink"))}
      </Link>
      {wide ? (
        <div className="grid grid-cols-[minmax(0,18rem)_minmax(0,1fr)] items-start gap-6">
          {mine}
          {main}
        </div>
      ) : view.kind === "detail" && selected ? (
        main
      ) : (
        <div className="flex flex-col gap-6">
          {main}
          {mine}
        </div>
      )}
    </div>
  );
}
