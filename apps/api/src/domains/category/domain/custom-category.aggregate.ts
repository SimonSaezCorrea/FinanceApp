import { reference } from "@finance/contracts";

import { CategoryNameTakenError } from "./errors";

export interface PlannedCategory {
  userId: string;
  name: string;
  nameKey: string;
  icon: string;
  kind: reference.CategoryKind;
}

/**
 * A person's own category (specs/044). Pure rules: the input is already shaped by
 * the contract (trimmed, 1–30 chars, a known icon); what's left is what only the
 * domain knows — a name can't repeat a catalogue category in either language.
 * Uniqueness among their own and the cap are enforced by the table itself.
 */
export const CustomCategory = {
  /** The normalized key a name is compared by. Throws when it names a catalogue category. */
  keyFor(name: string): string {
    const key = reference.normalizeCategoryName(name);
    if (reference.CATALOGUE_CATEGORY_NAMES.includes(key)) throw new CategoryNameTakenError();
    return key;
  },

  planCreation(userId: string, input: reference.CreateCategory): PlannedCategory {
    return {
      userId,
      name: input.name,
      nameKey: CustomCategory.keyFor(input.name),
      icon: input.icon,
      kind: input.kind,
    };
  },

  /** Whether a category of `kind` can hold rows of these types. */
  kindFits(kind: reference.CategoryKind, usage: { expense: number; income: number }): boolean {
    if (kind === "BOTH") return true;
    return kind === "EXPENSE" ? usage.income === 0 : usage.expense === 0;
  },
};
