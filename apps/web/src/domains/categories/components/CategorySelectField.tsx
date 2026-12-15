import { useState } from "react";
import { useTranslation } from "react-i18next";

import type { reference } from "@finance/contracts";

import type { SearchableSelectOption } from "@finance/ui/src/shared/ui/searchable-select";
import { FormSelectField } from "../../../shared/ui/form";
import { CategoryFormPanel } from "./CategoryFormPanel";

const NEW_CATEGORY = "__new_category__";

interface Props {
  id?: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  /** The options to pick from, already filtered by type (`useCategoryCatalog().optionsFor`). */
  options: SearchableSelectOption[];
  placeholder?: string;
  /** The type a category created from here starts with. */
  newKind: reference.CategoryKind;
}

/**
 * A category picker that also offers "+ Nueva categoría": creating one opens the
 * form on top of the current one, and the new category ends up selected, with
 * whatever was already written left as it was (specs/044 FR-012).
 */
export function CategorySelectField({ newKind, options, onChange, ...rest }: Readonly<Props>) {
  const { t } = useTranslation();
  const [creating, setCreating] = useState(false);
  return (
    <>
      <FormSelectField
        {...rest}
        options={[...options, { value: NEW_CATEGORY, label: t("customCategories.newOption") }]}
        onChange={(v) => (v === NEW_CATEGORY ? setCreating(true) : onChange(v))}
      />
      {creating ? (
        <CategoryFormPanel
          open
          onOpenChange={setCreating}
          initialKind={newKind}
          onSaved={(saved) => onChange(saved.id)}
        />
      ) : null}
    </>
  );
}
