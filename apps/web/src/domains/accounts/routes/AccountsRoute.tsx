import { Plus } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { useTranslation } from "react-i18next";

import { formatMoney } from "@finance/money";

import { ApproxAmount } from "../../exchange-rates/components/ApproxAmount";
import { Button } from "@finance/ui/src/shared/ui/button";
import {
  ACCOUNTS_PANES_MIN_WIDTH,
  PANES_ROOMY_MIN_WIDTH,
  useElementWidth,
} from "../../../shared/lib/useElementWidth";
import { PageHeader } from "../../../shared/ui/page-header";
import { Segmented } from "../../../shared/ui/segmented";
import { Skeleton } from "../../../shared/ui/skeleton";
import { EmptyState, ErrorState } from "../../../shared/ui/states";
import { AccountListRow } from "../components/AccountListRow";
import { AccountPane } from "../components/AccountPane";
import { AccountCreateModal } from "../components/AccountCreateModal";
import { FirstStepsCard } from "../components/FirstStepsCard";
import { useFirstSteps } from "../hooks/useFirstSteps";
import { NEW_ACCOUNT_PARAM } from "../lib/onboarding";
import { AccountsSkeleton } from "../components/AccountsSkeleton";
import { useDebts } from "../../debts/hooks/useDebts";
import { AccountsSummary } from "../components/AccountsSummary";
import { GroupByMenu } from "../components/GroupByMenu";
import { useAuth } from "../../auth/hooks/useAuth";
import { useAccounts } from "../hooks/useAccounts";
import { type GroupBy, groupAccounts } from "../lib/grouping";

type StatusFilter = "all" | "active" | "inactive";

export function AccountsRoute() {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const primaryCurrency = user?.preferredCurrency ?? "CLP";
  // Wide: the list sits beside the chosen account (its cards and movements). Narrower: the same
  // rows, and tapping one goes straight to the account's detail.
  const [measure, width] = useElementWidth();
  const wide = width !== null && width >= ACCOUNTS_PANES_MIN_WIDTH;
  const roomy = width !== null && width >= PANES_ROOMY_MIN_WIDTH;
  const navigate = useNavigate();
  const [filter, setFilter] = useState<StatusFilter>("all");
  const [groupBy, setGroupBy] = useState<GroupBy>("currency");
  // Arriving from the guide (`/accounts?nueva=1`) opens the form; the parameter is then dropped
  // so a reload or "back" doesn't open it again.
  const [searchParams, setSearchParams] = useSearchParams();
  const [modalOpen, setModalOpen] = useState(() => searchParams.has(NEW_ACCOUNT_PARAM));
  useEffect(() => {
    if (!searchParams.has(NEW_ACCOUNT_PARAM)) return;
    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current);
        next.delete(NEW_ACCOUNT_PARAM);
        return next;
      },
      { replace: true },
    );
  }, [searchParams, setSearchParams]);
  const { data: debtList } = useDebts();
  const firstSteps = useFirstSteps();
  const { data, isLoading, isError, error, refetch } = useAccounts(
    filter === "all" ? undefined : { status: filter },
  );
  // `data` is whatever the query last fetched SUCCESSFULLY — react-query keeps
  // it around across a failed refetch, so a connection drop after the list
  // already loaded once would otherwise show real numbers (net worth, "11
  // cuentas") right next to "se nos cortó la conexión". Treat it as empty
  // whenever the CURRENT state is an error, stale cache or not.
  const list = useMemo(() => (isError ? [] : (data ?? [])), [data, isError]);

  const selectedId = searchParams.get("cuenta");
  const selected = list.find((a) => a.id === selectedId) ?? list[0] ?? null;
  const select = (id: string) =>
    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current);
        next.set("cuenta", id);
        return next;
      },
      { replace: true },
    );

  const subtitle = useMemo(() => {
    const currencies = new Set(list.map((a) => a.currency)).size;
    return t("accounts.summary", { accounts: list.length, currencies });
  }, [list, t]);
  const subtitleOrNothing = list.length > 0 ? subtitle : undefined;

  const groups = useMemo(
    () =>
      groupAccounts(list, groupBy, {
        primaryCurrency,
        type: (type) => t(`accounts.type.${type}`),
        status: (status) => t(`accounts.status.${status}`),
        noInstitution: t("accounts.groupBy.noInstitution"),
        ungrouped: t("accounts.groupBy.allAccounts", { count: list.length }),
      }),
    [list, groupBy, primaryCurrency, t],
  );

  /** Group total, plus a "≈ pesos" hint (spec 030) when the group is a single USD figure. */
  const groupTotal = (totals: { currency: string; total: string }[]) => {
    const money = (value: string, currency: string) =>
      formatMoney(value, { locale: i18n.language, currency });
    const native = totals.map((x) => money(x.total, x.currency)).join(" · ");
    const single = totals.length === 1 ? totals[0] : undefined;
    return { native, single };
  };

  // Rendered by both the loaded view and the skeleton: these controls are client
  // state, so hiding them while the list loads would be hiding something we have.
  const filterRow = (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <Segmented
        size="sm"
        // Compact and left-aligned: it's a secondary filter, not a full-width control.
        className="self-start"
        aria-label={t("accounts.filter.label")}
        value={filter}
        onChange={setFilter}
        options={[
          { value: "all", label: t("accounts.filter.all") },
          { value: "active", label: t("accounts.filter.active") },
          { value: "inactive", label: t("accounts.filter.inactive") },
        ]}
      />
      {/* Grouping only means something once there are accounts to group. */}
      {isLoading || list.length > 0 ? <GroupByMenu value={groupBy} onChange={setGroupBy} /> : null}
    </div>
  );

  return (
    <div ref={measure} className="flex flex-col gap-5">
      <PageHeader
        help="accounts"
        title={t("accounts.title")}
        description={
          // Reserved while loading: without it the header grows a line the moment
          // the count arrives and pushes the whole page down.
          isLoading ? <Skeleton className="mt-1.5 h-[13px] w-40" /> : subtitleOrNothing
        }
        actions={
          <Button variant="accent" onClick={() => setModalOpen(true)}>
            <Plus className="h-4 w-4" aria-hidden />
            {t("accounts.new")}
          </Button>
        }
      />

      <AccountCreateModal
        open={modalOpen}
        onOpenChange={setModalOpen}
        holder={user?.name ?? undefined}
      />

      {/* Here only while the first step — an account — is pending: it's what this page is for. */}
      {firstSteps.show && !firstSteps.done.account ? (
        <FirstStepsCard
          done={firstSteps.done}
          onHide={firstSteps.hide}
          actions={{ account: () => setModalOpen(true) }}
          className="mb-6"
        />
      ) : null}

      {isLoading ? (
        <AccountsSkeleton
          label={t("app.loading")}
          primaryCurrency={primaryCurrency}
          // The filters are ours, not the server's: they stay live while the list
          // loads (switching one just re-runs the query behind the same skeleton).
          controls={filterRow}
        />
      ) : (
        <>
          {/* Rendered regardless of outcome — it hides itself only when there's
              genuinely nothing to summarize; on a failed load it stays up with
              dashes instead of real (stale) figures, so the filter row below
              it — and the "Nueva cuenta" button above — get to stay live too,
              instead of the whole page swapping out for a lone error card. */}
          <AccountsSummary
            list={list}
            primaryCurrency={primaryCurrency}
            unavailable={isError}
            debtList={debtList ?? []}
          />

          {filterRow}

          {isError ? (
            <ErrorState error={error} onRetry={() => refetch()} />
          ) : list.length === 0 ? (
            <EmptyState title={t("accounts.empty")} />
          ) : (
            <div
              className={
                wide
                  ? roomy
                    ? "grid grid-cols-[24rem_minmax(0,1fr)] items-start gap-8"
                    : "grid grid-cols-[18rem_minmax(0,1fr)] items-start gap-5"
                  : "contents"
              }
            >
              <div className="flex min-w-0 flex-col gap-5">
                {groups.map((group) => {
                  const total = groupTotal(group.totals);
                  return (
                    <section key={group.key} className="flex flex-col gap-3">
                      <div className="flex items-center gap-3">
                        <h2 className="text-xs sm:text-[11px] font-semibold uppercase tracking-[0.09em] text-dim">
                          {group.title}
                          <span className="ml-2 font-normal normal-case tracking-normal">
                            {t("accounts.groupBy.count", { count: group.accounts.length })}
                          </span>
                        </h2>
                        <span className="h-px flex-1 bg-border" />
                        {/* A multi-currency group lists one total per currency (no summing across). */}
                        <span className="text-[12.5px] font-semibold tabular-nums">
                          {total.native}
                          {total.single ? (
                            <ApproxAmount
                              amount={total.single.total}
                              currency={total.single.currency}
                              className="ml-1.5 font-normal text-dim"
                            />
                          ) : null}
                        </span>
                      </div>
                      <div className="flex flex-col">
                        {group.accounts.map((acc) => (
                          <AccountListRow
                            key={acc.id}
                            account={acc}
                            compact={wide && !roomy}
                            selected={wide && selected?.id === acc.id}
                            onSelect={() => {
                              if (wide) select(acc.id);
                              else navigate(`/accounts/${acc.id}`);
                            }}
                          />
                        ))}
                      </div>
                    </section>
                  );
                })}
              </div>
              {wide && selected ? (
                <div className="sticky top-0">
                  <AccountPane
                    key={selected.id}
                    account={selected}
                    holder={user?.name ?? undefined}
                    compact={wide && !roomy}
                  />
                </div>
              ) : null}
            </div>
          )}
        </>
      )}
    </div>
  );
}
