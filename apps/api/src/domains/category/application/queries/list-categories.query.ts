import type { UserScopedCommand as UserScopedQuery } from "../../../../infra/cqrs/base-command.handler";

/** The catalogue plus the caller's own categories (specs/044). */
export class ListCategoriesQuery implements UserScopedQuery {
  readonly scope = "user" as const;
  constructor(public readonly userId: string) {}
}

/** What deleting one of the caller's categories would move (FR-006). */
export class GetCategoryDeletionImpactQuery implements UserScopedQuery {
  readonly scope = "user" as const;
  constructor(
    public readonly userId: string,
    public readonly id: string,
  ) {}
}
