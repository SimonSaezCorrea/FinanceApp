import type { reference } from "@finance/contracts";

import type { UserScopedCommand } from "../../../../infra/cqrs/base-command.handler";

/** Commands of the `category` domain (specs/044), one class per mutation. */
export class CreateCategoryCommand implements UserScopedCommand {
  readonly scope = "user" as const;
  constructor(
    public readonly userId: string,
    public readonly input: reference.CreateCategory,
  ) {}
}

export class UpdateCategoryCommand implements UserScopedCommand {
  readonly scope = "user" as const;
  constructor(
    public readonly userId: string,
    public readonly id: string,
    public readonly patch: reference.UpdateCategory,
  ) {}
}

export class RemoveCategoryCommand implements UserScopedCommand {
  readonly scope = "user" as const;
  constructor(
    public readonly userId: string,
    public readonly id: string,
    public readonly input: reference.RemoveCategory,
  ) {}
}

/** Hide a catalogue category and/or change the type it serves, for this person only. */
export class UpdateCategoryPreferenceCommand implements UserScopedCommand {
  readonly scope = "user" as const;
  constructor(
    public readonly userId: string,
    public readonly id: string,
    public readonly patch: reference.UpdateCategoryPreference,
  ) {}
}
