import type { reference } from "@finance/contracts";

export const CATEGORY_PREFERENCE = Symbol("CATEGORY_PREFERENCE");

export interface CategoryPreferenceRow {
  categoryId: string;
  hidden: boolean;
  kind: reference.CategoryKind | null;
}

/** A person's settings over catalogue categories. No row = the catalogue default. */
export interface CategoryPreferencePort {
  listForUser(userId: string): Promise<CategoryPreferenceRow[]>;
  findOne(userId: string, categoryId: string): Promise<CategoryPreferenceRow | null>;
  /** Absolute state (retry-safe): only the given fields change. */
  upsert(
    userId: string,
    categoryId: string,
    patch: { hidden?: boolean; kind?: reference.CategoryKind | null },
  ): Promise<void>;
}
