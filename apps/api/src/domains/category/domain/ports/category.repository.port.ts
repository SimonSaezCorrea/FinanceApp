import type { reference } from "@finance/contracts";

import type { PlannedCategory } from "../custom-category.aggregate";

export const CATEGORY_REPOSITORY = Symbol("CATEGORY_REPOSITORY");

export type CreateOwnResult =
  { status: "OK"; category: reference.Category } | { status: "LIMIT" } | { status: "TAKEN" };

export type UpdateOwnResult =
  { status: "OK"; category: reference.Category } | { status: "NOT_FOUND" } | { status: "TAKEN" };

/** Domain-owned port (Adapter, FR-011) — zero Prisma imports. The catalogue is
 * global; a person's own categories are scoped to them in every query. */
export interface CategoryRepositoryPort {
  /** What `userId` can see — the catalogue (system rows included, the web needs
   * them to label server-assigned movements) plus their own — in picker order. */
  findAll(userId: string): Promise<reference.Category[]>;

  /** One catalogue row (system ones included) with its catalogue defaults, or `null`. */
  findCatalogue(id: string): Promise<reference.Category | null>;

  /** One of their OWN categories (never a catalogue row). */
  findOwn(userId: string, id: string): Promise<reference.Category | null>;

  /** Creates one unless they already have `limit`. Serialized per person so two
   * concurrent creations can't both pass the cap. */
  createOwn(plan: PlannedCategory, limit: number): Promise<CreateOwnResult>;

  updateOwn(
    userId: string,
    id: string,
    patch: { name?: string; nameKey?: string; icon?: string; kind?: reference.CategoryKind },
  ): Promise<UpdateOwnResult>;

  /** Locks the row of one of their own (`FOR UPDATE`); `null` when it isn't theirs / doesn't exist. */
  lockOwnWithTx(tx: unknown, userId: string, id: string): Promise<reference.Category | null>;

  deleteOwnWithTx(tx: unknown, userId: string, id: string): Promise<void>;
}
