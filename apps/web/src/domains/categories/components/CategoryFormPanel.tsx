import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import { reference } from "@finance/contracts";
import { ApiRequestError } from "@finance/client";

import { cn } from "@finance/ui/src/shared/lib/cn";
import { FormSurface } from "@finance/ui/src/shared/ui/overlay";
import { CATEGORY_ICON_GROUPS, CUSTOM_CATEGORY_ICONS } from "../../../shared/lib/categoryIcons";
import { FormNotice, FormSelectField, FormTextField } from "../../../shared/ui/form";
import { useCategoryMutations } from "../hooks/useCategoryMutations";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The category being edited; omitted = a new one. */
  category?: reference.Category;
  /** The type a new category starts with (the movement being registered, if any). */
  initialKind?: reference.CategoryKind;
  /** Called with the saved category (the selector uses it to pick it). */
  onSaved?: (category: reference.Category) => void;
}

const KINDS: reference.CategoryKind[] = ["EXPENSE", "INCOME", "BOTH"];

/** Create or edit one of the person's own categories: name, icon, type (specs/044). */
export function CategoryFormPanel({
  open,
  onOpenChange,
  category,
  initialKind = "EXPENSE",
  onSaved,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const { create, update } = useCategoryMutations();
  const editing = category !== undefined;
  const [name, setName] = useState(category?.name ?? "");
  const [icon, setIcon] = useState<reference.CategoryIcon>(
    (category?.icon as reference.CategoryIcon | null | undefined) ?? "star",
  );
  const [kind, setKind] = useState<reference.CategoryKind>(category?.kind ?? initialKind);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");

  const trimmed = name.trim();
  const dirty = editing
    ? trimmed !== category.name || icon !== category.icon || kind !== category.kind
    : trimmed.length > 0;
  const submitting = create.isPending || update.isPending;
  const sections = useMemo(() => {
    const needle = reference.normalizeCategoryName(query);
    return CATEGORY_ICON_GROUPS.map((g) => ({
      id: g.id,
      icons: g.icons.filter(
        (key) =>
          needle === "" ||
          key.includes(needle) ||
          reference.normalizeCategoryName(t(`customCategories.iconNames.${key}`)).includes(needle),
      ),
    })).filter((g) => g.icons.length > 0);
  }, [query, t]);

  function fail(err: unknown) {
    const code = err instanceof ApiRequestError ? err.code : "INTERNAL_ERROR";
    setError(t(`errors.${code}`, { defaultValue: t("errors.INTERNAL_ERROR") }));
  }

  function submit() {
    setError(null);
    const done = (saved: reference.Category) => {
      toast.success(t(editing ? "customCategories.saved" : "customCategories.created"));
      onSaved?.(saved);
      onOpenChange(false);
    };
    if (editing) {
      update.mutate(
        { id: category.id, body: { name: trimmed, icon, kind } },
        { onSuccess: done, onError: fail },
      );
    } else {
      create.mutate({ name: trimmed, icon, kind }, { onSuccess: done, onError: fail });
    }
  }

  return (
    <FormSurface
      open={open}
      onOpenChange={onOpenChange}
      mode={editing ? "edit" : "create"}
      surface="panel"
      eyebrow={editing ? t("customCategories.edit") : t("customCategories.new")}
      title={editing ? (category.name ?? "") : t("customCategories.new")}
      hideCancel
      canSubmit={trimmed.length > 0}
      submitting={submitting}
      dirty={dirty}
      onSubmit={submit}
    >
      <div className="flex flex-col gap-5">
        <div className="flex flex-col">
          <FormTextField
            id="custom-category-name"
            label={t("customCategories.form.name")}
            value={name}
            onChange={setName}
            placeholder={t("customCategories.form.namePlaceholder")}
            autoFocus={!editing}
          />
          <FormSelectField
            id="custom-category-kind"
            label={t("customCategories.form.kind")}
            value={kind}
            onChange={(v) => setKind(v as reference.CategoryKind)}
            options={KINDS.map((k) => ({ value: k, label: t(`customCategories.kind.${k}`) }))}
          />
        </div>
        <div className="flex flex-col gap-3">
          <span className="text-sm text-muted-foreground">{t("customCategories.form.icon")}</span>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("customCategories.form.iconSearch")}
            aria-label={t("customCategories.form.iconSearch")}
            className="h-10 rounded-md border border-input bg-background px-3 text-base sm:text-sm"
          />
          <div className="flex max-h-80 flex-col gap-4 overflow-y-auto pr-1">
            {sections.map((section) => (
              <div key={section.id} className="flex flex-col gap-2">
                <span className="text-xs font-medium uppercase tracking-wide text-dim">
                  {t(`customCategories.iconGroups.${section.id}`)}
                </span>
                <div className="flex flex-wrap gap-2" role="group">
                  {section.icons.map((key) => {
                    const Icon = CUSTOM_CATEGORY_ICONS[key];
                    const label = t(`customCategories.iconNames.${key}`);
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setIcon(key)}
                        aria-label={label}
                        title={label}
                        aria-pressed={icon === key}
                        className={cn(
                          "flex h-9 w-9 items-center justify-center rounded-full border-2 bg-chip text-foreground",
                          icon === key ? "border-foreground" : "border-transparent",
                        )}
                      >
                        <Icon className="h-4 w-4" aria-hidden />
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
            {sections.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t("customCategories.form.iconNone")}</p>
            ) : null}
          </div>
        </div>
        {error ? <FormNotice tone="warning">{error}</FormNotice> : null}
      </div>
    </FormSurface>
  );
}
