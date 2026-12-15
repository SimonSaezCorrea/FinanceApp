export const MOVEMENT_TEMPLATE_CATEGORY_USAGE = Symbol("MOVEMENT_TEMPLATE_CATEGORY_USAGE");

/** Narrow port over the `movement-template` table for the `category` domain's delete-with-reassign (specs/044). */
export interface CategoryUsagePort {
  /** How many of this person's rows use the category, split by the movement type they are. */
  usage(userId: string, categoryId: string): Promise<{ expense: number; income: number }>;
  /** Rows per category (only categories this person uses), for the usage column of the categories screen. */
  countsByCategory(userId: string): Promise<Record<string, number>>;
  /** Moves every row that used `from` to `to` (`null` = no category), inside the caller's transaction. */
  reassignWithTx(tx: unknown, userId: string, from: string, to: string | null): Promise<void>;
}
