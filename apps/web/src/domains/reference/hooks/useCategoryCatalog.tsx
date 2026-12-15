import { useCallback, useMemo } from "react";
import { useTranslation } from "react-i18next";

import { reference } from "@finance/contracts";

import { CategoryCodeIcon } from "../../../shared/ui/category-icon";
import { sortByLabel } from "../lib/sortCategoryOptions";
import { useCategories } from "./useReference";

/** A `FormSelectField` option for a category (value = its id). */
export interface CategoryOption {
  value: string;
  label: string;
  icon: React.ReactNode;
}

/**
 * The global category catalogue, resolved for display: the API only returns a
 * `code`, the name comes from `categories.<code>` in es/en.
 *
 * - `nameOf(id)` → the localized name, or `null` for no/unknown category.
 * - `codeOf(id)` → the catalogue code (drives the icon).
 * - `optionsFor(type, currentId)` → the picker options a user may choose for a
 *   movement of `type` (`reference.isCategorySelectable`, the same predicate the
 *   API enforces), plus `currentId` when it isn't among them — a movement the
 *   server categorised itself ("Deudas") still shows its category when edited.
 *   Sorted alphabetically in the active language; callers put "Sin categoría" first.
 */
export function useCategoryCatalog() {
  const { t, i18n } = useTranslation();
  const { data } = useCategories();

  const byId = useMemo(() => new Map((data ?? []).map((c) => [c.id, c])), [data]);

  const codeOf = useCallback(
    (id: string | null | undefined) => (id ? (byId.get(id)?.code ?? null) : null),
    [byId],
  );

  const iconOf = useCallback(
    (id: string | null | undefined) => (id ? (byId.get(id)?.icon ?? null) : null),
    [byId],
  );

  /** A person’s own category is shown by the name they wrote; a catalogue one is translated. */
  const labelOf = useCallback(
    (c: reference.Category) => c.name ?? t(`categories.${c.code}`, { defaultValue: c.code ?? "" }),
    [t],
  );

  const nameOf = useCallback(
    (id: string | null | undefined) => {
      const c = id ? byId.get(id) : undefined;
      return c ? labelOf(c) : null;
    },
    [byId, labelOf],
  );

  const optionsFor = useCallback(
    (type?: "INCOME" | "EXPENSE", currentId?: string | null): CategoryOption[] => {
      const toOption = (c: reference.Category): CategoryOption => ({
        value: c.id,
        label: labelOf(c),
        icon: (
          <CategoryCodeIcon
            code={c.code}
            iconKey={c.icon}
            className="h-4 w-4 shrink-0 text-muted-foreground"
          />
        ),
      });
      const list = (data ?? []).filter((c) => !c.hidden && reference.isCategorySelectable(c, type));
      const current = currentId ? byId.get(currentId) : undefined;
      if (current && !list.includes(current)) list.push(current);
      return sortByLabel(list.map(toOption), i18n.language);
    },
    [byId, data, labelOf, i18n.language],
  );

  return { categories: data ?? [], labelOf, codeOf, iconOf, nameOf, optionsFor };
}
