import { Eye, EyeOff, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import { reference } from "@finance/contracts";
import { ApiRequestError } from "@finance/client";

import { cn } from "@finance/ui/src/shared/lib/cn";
import { Button } from "@finance/ui/src/shared/ui/button";
import { SearchableSelect } from "@finance/ui/src/shared/ui/searchable-select";
import { CategoryCodeIcon } from "../../../shared/ui/category-icon";
import { Card } from "../../../shared/ui/card";
import { RowCheckbox } from "../../../shared/ui/row-checkbox";
import { Table, TD, TH, THead, TR } from "../../../shared/ui/table";
import { SELECTION_BAR } from "../../../shared/ui/selection-bar";
import { PageHeader } from "../../../shared/ui/page-header";
import { ErrorState } from "../../../shared/ui/states";
import { useCategories } from "../../reference/hooks/useReference";
import { useCategoryCatalog } from "../../reference/hooks/useCategoryCatalog";
import { CategoryFormPanel } from "../components/CategoryFormPanel";
import { DeleteCategoryConfirm } from "../components/DeleteCategoryConfirm";
import { useCategoryMutations } from "../hooks/useCategoryMutations";

type Tab = "all" | "EXPENSE" | "INCOME" | "own" | "hidden";
const TABS: Tab[] = ["all", "EXPENSE", "INCOME", "own", "hidden"];
const KINDS: reference.CategoryKind[] = ["EXPENSE", "INCOME", "BOTH"];

const fits = (c: reference.Category, tab: Tab) => {
  if (tab === "hidden") return !!c.hidden;
  if (c.hidden) return false;
  if (tab === "own") return !!c.isCustom;
  return tab === "all" || c.kind === "BOTH" || c.kind === tab;
};

type Origin = "all" | "own" | "mifik" | "automatic";
type Uses = "all" | "used" | "unused";
type KindFilter = "all" | reference.CategoryKind;

const originOf = (c: reference.Category): Exclude<Origin, "all"> =>
  c.isCustom ? "own" : c.isSystem ? "automatic" : "mifik";

/** Column header that doubles as its filter: the column name until a value is picked. */
function HeaderFilter<V extends string>({
  name,
  value,
  onChange,
  options,
  allLabel,
  ariaLabel,
}: {
  name: string;
  value: V | "all";
  onChange: (v: V | "all") => void;
  options: { value: V; label: string }[];
  allLabel: string;
  ariaLabel: string;
}) {
  const active = value !== "all";
  return (
    <SearchableSelect
      variant="inline"
      hideSearch
      align="start"
      className={cn("w-auto justify-start", active && "text-primary")}
      value={value}
      onChange={(v) => onChange(v as V | "all")}
      options={[{ value: "all", label: allLabel }, ...options]}
      displayValue={active ? undefined : name}
      aria-label={ariaLabel}
    />
  );
}

/** First letter without accents, so «Árbol» sits under A; anything else under #. */
const letterOf = (label: string) => {
  const first = reference.normalizeCategoryName(label).charAt(0).toUpperCase();
  return /[A-Z]/.test(first) ? first : "#";
};

/**
 * "Categorías" (specs/044): every category in one alphabetical list grouped by letter —
 * the person's own and mifik's, the automatic ones included. Catalogue rows can be
 * hidden or retyped, one at a time or several at once; own rows are edited or deleted.
 */
export function CategoriesRoute() {
  const { t, i18n } = useTranslation();
  const { preference } = useCategoryMutations();
  const { isLoading, isError, error, refetch } = useCategories();
  const { categories, labelOf } = useCategoryCatalog();
  const [formFor, setFormFor] = useState<reference.Category | "new" | null>(null);
  const [deleting, setDeleting] = useState<reference.Category | null>(null);
  const [tab, setTab] = useState<Tab>("all");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [typeMenu, setTypeMenu] = useState(false);
  const [originFilter, setOriginFilter] = useState<Origin>("all");
  const [usesFilter, setUsesFilter] = useState<Uses>("all");
  const [kindFilter, setKindFilter] = useState<KindFilter>("all");
  const columnFilters = [originFilter, usesFilter, kindFilter].filter((f) => f !== "all").length;
  const clearColumnFilters = () => {
    setOriginFilter("all");
    setUsesFilter("all");
    setKindFilter("all");
  };

  const ownCount = categories.filter((c) => c.isCustom).length;
  const atLimit = ownCount >= reference.CUSTOM_CATEGORY_LIMIT;
  const needle = reference.normalizeCategoryName(query);

  const counts = useMemo(
    () =>
      Object.fromEntries(
        TABS.map((x) => [x, categories.filter((c) => fits(c, x)).length]),
      ) as Record<Tab, number>,
    [categories],
  );

  const groups = useMemo(() => {
    const collator = new Intl.Collator(i18n.language, { sensitivity: "base", numeric: true });
    const items = categories
      .filter((c) => fits(c, tab))
      .map((c) => ({ c, label: labelOf(c) }))
      .filter((i) => needle === "" || reference.normalizeCategoryName(i.label).includes(needle))
      .filter((i) => originFilter === "all" || originOf(i.c) === originFilter)
      .filter((i) => usesFilter === "all" || (usesFilter === "used") === (i.c.usageCount ?? 0) > 0)
      .filter((i) => kindFilter === "all" || i.c.kind === kindFilter)
      .sort((a, b) => collator.compare(a.label, b.label));
    const by = new Map<string, typeof items>();
    for (const i of items) {
      const letter = letterOf(i.label);
      by.set(letter, [...(by.get(letter) ?? []), i]);
    }
    return [...by.entries()];
  }, [categories, tab, needle, originFilter, usesFilter, kindFilter, labelOf, i18n.language]);

  // Every row of this tab can be hidden or retyped.
  const selectable = groups.flatMap(([, items]) => items.map((i) => i.c.id));
  const byId = new Map(categories.map((c) => [c.id, c]));
  const picked = selected.filter((id) => byId.has(id));

  function fail(err: unknown) {
    const code = err instanceof ApiRequestError ? err.code : "INTERNAL_ERROR";
    toast.error(t(`errors.${code}`, { defaultValue: t("errors.INTERNAL_ERROR") }));
  }

  function setPreference(id: string, body: reference.UpdateCategoryPreference) {
    preference.mutate({ id, body }, { onError: fail });
  }

  async function applyToSelected(body: reference.UpdateCategoryPreference) {
    const results = await Promise.allSettled(
      picked.map((id) => preference.mutateAsync({ id, body })),
    );
    const failed = results.filter((r) => r.status === "rejected").length;
    if (failed > 0) toast.error(t("customCategories.bulk.partial", { count: failed }));
    setSelected([]);
    setTypeMenu(false);
  }

  const toggle = (id: string) =>
    setSelected((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));

  const showingHidden = tab === "hidden";
  const empty = !isLoading && groups.length === 0;
  const filtered = needle !== "" || columnFilters > 0;

  return (
    <div className="flex flex-col gap-6 pb-28">
      <PageHeader
        title={t("customCategories.title")}
        description={t("customCategories.subtitle", { max: reference.CUSTOM_CATEGORY_LIMIT })}
        actions={
          <Button variant="accent" disabled={atLimit} onClick={() => setFormFor("new")}>
            <Plus className="h-4 w-4" aria-hidden />
            {t("customCategories.new")}
          </Button>
        }
      />
      {atLimit ? (
        <p className="-mt-2 text-xs text-muted-foreground">{t("customCategories.limitReached")}</p>
      ) : null}

      {isError ? (
        <ErrorState inline error={error} onRetry={() => void refetch()} />
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-x-4 border-b border-border">
            <div role="tablist" className="flex gap-5">
              {TABS.map((x) => (
                <button
                  key={x}
                  type="button"
                  role="tab"
                  aria-selected={tab === x}
                  onClick={() => setTab(x)}
                  className={cn(
                    "-mb-px h-11 whitespace-nowrap border-b-2 text-sm font-medium transition-colors",
                    tab === x
                      ? "border-primary text-foreground"
                      : "border-transparent text-muted-foreground hover:text-foreground",
                  )}
                >
                  {t(`customCategories.tabs.${x}`)}{" "}
                  <span className="font-normal tabular-nums text-muted-foreground">
                    {counts[x]}
                  </span>
                </button>
              ))}
            </div>
            <label className="flex h-11 items-center gap-2 text-muted-foreground">
              <Search className="h-4 w-4" aria-hidden />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t("customCategories.search")}
                aria-label={t("customCategories.search")}
                className="h-9 w-40 bg-transparent text-base text-foreground outline-none placeholder:text-muted-foreground sm:text-sm"
              />
            </label>
          </div>

          {empty ? (
            <div className="flex flex-col items-start gap-2 rounded-xl border border-dashed border-border p-6">
              <h2 className="text-base font-semibold">
                {filtered
                  ? needle
                    ? t("customCategories.noResults.title", { query: query.trim() })
                    : t("customCategories.noResults.titleFilters")
                  : showingHidden
                    ? t("customCategories.noHidden.title")
                    : t("customCategories.noneHere.title")}
              </h2>
              <p className="max-w-[44ch] text-sm text-muted-foreground">
                {filtered
                  ? t("customCategories.noResults.body")
                  : showingHidden
                    ? t("customCategories.noHidden.body")
                    : t("customCategories.noneHere.body")}
              </p>
              {filtered ? (
                <button
                  type="button"
                  onClick={() => {
                    setQuery("");
                    clearColumnFilters();
                  }}
                  className="text-sm font-medium text-primary"
                >
                  {t("customCategories.noResults.clear")}
                </button>
              ) : null}
            </div>
          ) : (
            <Card className="overflow-hidden p-0">
              <Table className="table-fixed">
                <THead className="bg-muted/50">
                  <TR>
                    <TH className="w-10">
                      <RowCheckbox
                        checked={
                          selectable.length > 0 && selectable.every((id) => picked.includes(id))
                        }
                        indeterminate={selectable.some((id) => picked.includes(id))}
                        onChange={() =>
                          setSelected(
                            selectable.every((id) => picked.includes(id)) ? [] : selectable,
                          )
                        }
                        label={t("customCategories.selectAll")}
                      />
                    </TH>
                    <TH className="w-8" />
                    <TH>{t("customCategories.columns.name")}</TH>
                    <TH className="hidden w-40 sm:table-cell">
                      <HeaderFilter<Exclude<Origin, "all">>
                        allLabel={t("customCategories.filter.all")}
                        ariaLabel={t("customCategories.filter.aria", {
                          name: t("customCategories.columns.origin"),
                        })}
                        name={t("customCategories.columns.origin")}
                        value={originFilter}
                        onChange={setOriginFilter}
                        options={(["own", "mifik", "automatic"] as const).map((o) => ({
                          value: o,
                          label: t(`customCategories.tag.${o}`),
                        }))}
                      />
                    </TH>
                    <TH numeric className="hidden w-32 sm:table-cell">
                      <HeaderFilter<Exclude<Uses, "all">>
                        allLabel={t("customCategories.filter.all")}
                        ariaLabel={t("customCategories.filter.aria", {
                          name: t("customCategories.columns.uses"),
                        })}
                        name={t("customCategories.columns.uses")}
                        value={usesFilter}
                        onChange={setUsesFilter}
                        options={(["used", "unused"] as const).map((u) => ({
                          value: u,
                          label: t(`customCategories.filter.${u}`),
                        }))}
                      />
                    </TH>
                    <TH className="hidden w-44 sm:table-cell">
                      <HeaderFilter<reference.CategoryKind>
                        allLabel={t("customCategories.filter.all")}
                        ariaLabel={t("customCategories.filter.aria", {
                          name: t("customCategories.columns.kind"),
                        })}
                        name={t("customCategories.columns.kind")}
                        value={kindFilter}
                        onChange={setKindFilter}
                        options={KINDS.map((k) => ({
                          value: k,
                          label: t(`customCategories.kindShort.${k}`),
                        }))}
                      />
                    </TH>
                    <TH className="w-40 px-3 text-right">
                      {columnFilters > 0 ? (
                        <button
                          type="button"
                          onClick={clearColumnFilters}
                          className="text-xs font-medium normal-case tracking-normal text-primary"
                        >
                          {t("customCategories.filter.clear", { count: columnFilters })}
                        </button>
                      ) : null}
                    </TH>
                  </TR>
                </THead>
                <tbody>
                  {groups
                    .flatMap(([, items]) => items)
                    .map(({ c, label }) => {
                      const own = !!c.isCustom;
                      const on = picked.includes(c.id);
                      const origin = own
                        ? t("customCategories.tag.own")
                        : c.isSystem
                          ? t("customCategories.tag.automatic")
                          : t("customCategories.tag.mifik");
                      return (
                        <TR
                          key={c.id}
                          className={cn(
                            "hover:bg-muted/40",
                            on && "bg-primary/5",
                            c.hidden && "opacity-60",
                          )}
                        >
                          <TD className="w-10">
                            <RowCheckbox
                              checked={on}
                              onChange={() => toggle(c.id)}
                              label={t("customCategories.selectAria", { name: label })}
                            />
                          </TD>
                          <TD>
                            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-muted text-muted-foreground">
                              <CategoryCodeIcon
                                code={c.code}
                                iconKey={c.icon}
                                className="h-4 w-4"
                              />
                            </span>
                          </TD>
                          <TD>
                            <span className="block truncate font-medium" title={label}>
                              {label}
                            </span>
                            <span className="block truncate text-xs text-muted-foreground sm:hidden">
                              {origin} ·{" "}
                              {t("customCategories.usesShort", { count: c.usageCount ?? 0 })}
                            </span>
                          </TD>
                          <TD className="hidden sm:table-cell">
                            <span className="block truncate text-muted-foreground">{origin}</span>
                          </TD>
                          <TD className="hidden text-right tabular-nums sm:table-cell">
                            {c.usageCount ?? 0}
                          </TD>
                          <TD className="hidden sm:table-cell">
                            <SearchableSelect
                              variant="inline"
                              hideSearch
                              align="start"
                              className="w-auto justify-start text-muted-foreground"
                              value={c.kind}
                              disabled={preference.isPending}
                              onChange={(v) =>
                                setPreference(c.id, { kind: v as reference.CategoryKind })
                              }
                              options={KINDS.map((k) => ({
                                value: k,
                                label: t(`customCategories.kindShort.${k}`),
                              }))}
                              aria-label={t("customCategories.kindAria", { name: label })}
                            />
                          </TD>
                          <TD className="px-3 py-2">
                            <div className="flex items-center justify-end">
                              {own ? (
                                <>
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    className="h-11 w-11 px-0"
                                    aria-label={t("customCategories.editAria", { name: label })}
                                    onClick={() => setFormFor(c)}
                                  >
                                    <Pencil className="h-4 w-4" aria-hidden />
                                  </Button>
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    className="h-11 w-11 px-0 text-destructive"
                                    aria-label={t("customCategories.deleteAria", { name: label })}
                                    onClick={() => setDeleting(c)}
                                  >
                                    <Trash2 className="h-4 w-4" aria-hidden />
                                  </Button>
                                </>
                              ) : null}
                              <Button
                                variant="ghost"
                                size="sm"
                                className="h-11 w-11 px-0 text-muted-foreground"
                                disabled={preference.isPending}
                                aria-label={t(
                                  c.hidden
                                    ? "customCategories.showAria"
                                    : "customCategories.hideAria",
                                  { name: label },
                                )}
                                onClick={() => setPreference(c.id, { hidden: !c.hidden })}
                              >
                                {c.hidden ? (
                                  <Eye className="h-[18px] w-[18px]" aria-hidden />
                                ) : (
                                  <EyeOff className="h-[18px] w-[18px]" aria-hidden />
                                )}
                              </Button>
                            </div>
                          </TD>
                        </TR>
                      );
                    })}
                </tbody>
              </Table>
            </Card>
          )}
        </>
      )}

      {picked.length > 0 ? (
        <div
          role="region"
          aria-label={t("customCategories.bulk.region")}
          className={cn(
            "fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+4.5rem)] z-30 mx-auto flex max-w-3xl flex-wrap items-center gap-1 px-2 py-1.5 pl-4 sm:bottom-6",
            SELECTION_BAR,
          )}
        >
          <span className="flex-1 text-sm font-medium tabular-nums">
            {t("customCategories.bulk.selected", { count: picked.length })}
          </span>
          {typeMenu ? (
            KINDS.map((k) => (
              <Button
                key={k}
                variant="ghost"
                className="h-11 px-3"
                disabled={preference.isPending}
                onClick={() => void applyToSelected({ kind: k })}
              >
                {t(`customCategories.kindShort.${k}`)}
              </Button>
            ))
          ) : (
            <>
              <Button
                variant="ghost"
                className="h-11 gap-2 px-3"
                disabled={preference.isPending}
                onClick={() => void applyToSelected({ hidden: !showingHidden })}
              >
                {showingHidden ? (
                  <Eye className="h-4 w-4" aria-hidden />
                ) : (
                  <EyeOff className="h-4 w-4" aria-hidden />
                )}
                {t(showingHidden ? "customCategories.bulk.show" : "customCategories.bulk.hide")}
              </Button>
              <Button variant="ghost" className="h-11 px-3" onClick={() => setTypeMenu(true)}>
                {t("customCategories.bulk.type")}
              </Button>
            </>
          )}
          <Button
            variant="ghost"
            className="h-11 px-3 text-muted-foreground"
            onClick={() => {
              setSelected([]);
              setTypeMenu(false);
            }}
          >
            {t("customCategories.bulk.cancel")}
          </Button>
        </div>
      ) : null}

      {formFor ? (
        <CategoryFormPanel
          key={formFor === "new" ? "new" : formFor.id}
          open
          onOpenChange={(open) => !open && setFormFor(null)}
          category={formFor === "new" ? undefined : formFor}
        />
      ) : null}
      {deleting ? (
        <DeleteCategoryConfirm
          category={deleting}
          onOpenChange={(open) => !open && setDeleting(null)}
        />
      ) : null}
    </div>
  );
}
