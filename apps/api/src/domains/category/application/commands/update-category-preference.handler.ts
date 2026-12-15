import { Inject, Injectable } from "@nestjs/common";
import { CommandHandler, EventBus } from "@nestjs/cqrs";

import type { reference } from "@finance/contracts";

import { BaseCommandHandler, type HandleResult } from "../../../../infra/cqrs/base-command.handler";
import {
  CATEGORY_PREFERENCE,
  type CategoryPreferencePort,
} from "../../../category-preference/domain/ports/category-preference.port";
import { CustomCategory } from "../../domain/custom-category.aggregate";
import { CategoryKindInUseError, OwnCategoryNotFoundError } from "../../domain/errors";
import {
  CATEGORY_REPOSITORY,
  type CategoryRepositoryPort,
} from "../../domain/ports/category.repository.port";
import { CategoryUsageService } from "../category-usage.service";
import { UpdateCategoryPreferenceCommand } from "./category.commands";

/**
 * Hides a catalogue category and/or changes the movement type it serves, for this
 * person only. Absolute state (retry-safe, form (a)). System categories are
 * server-assigned and can't be changed; a type change that would orphan rows is refused.
 */
@Injectable()
@CommandHandler(UpdateCategoryPreferenceCommand)
export class UpdateCategoryPreferenceHandler extends BaseCommandHandler<
  UpdateCategoryPreferenceCommand,
  reference.Category,
  reference.Category
> {
  constructor(
    eventBus: EventBus,
    @Inject(CATEGORY_REPOSITORY) private readonly repo: CategoryRepositoryPort,
    @Inject(CATEGORY_PREFERENCE) private readonly prefs: CategoryPreferencePort,
    private readonly usage: CategoryUsageService,
  ) {
    super(eventBus);
  }

  protected async loadContext(
    command: UpdateCategoryPreferenceCommand,
  ): Promise<reference.Category> {
    const row =
      (await this.repo.findOwn(command.userId, command.id)) ??
      (await this.repo.findCatalogue(command.id));
    if (!row) throw new OwnCategoryNotFoundError();
    return row;
  }

  protected async handle(
    command: UpdateCategoryPreferenceCommand,
    catalogue: reference.Category,
  ): Promise<HandleResult<reference.Category>> {
    const { patch } = command;
    const write: { hidden?: boolean; kind?: reference.CategoryKind | null } = {};
    if (patch.hidden !== undefined) write.hidden = patch.hidden;
    if (patch.kind !== undefined) {
      // Back to the catalogue's own type = no override.
      const effective = patch.kind ?? catalogue.kind;
      const used = await this.usage.usageOf(command.userId, command.id);
      if (!CustomCategory.kindFits(effective, used)) throw new CategoryKindInUseError();
      if (catalogue.isCustom) {
        // Their own: the type lives on the row itself.
        if (patch.kind !== null && patch.kind !== catalogue.kind) {
          const res = await this.repo.updateOwn(command.userId, command.id, { kind: patch.kind });
          if (res.status === "NOT_FOUND") throw new OwnCategoryNotFoundError();
        }
      } else {
        write.kind = patch.kind === null || patch.kind === catalogue.kind ? null : patch.kind;
      }
    }
    if (write.hidden !== undefined || write.kind !== undefined)
      await this.prefs.upsert(command.userId, command.id, write);
    const all = await this.repo.findAll(command.userId);
    const result = all.find((c) => c.id === command.id);
    if (!result) throw new OwnCategoryNotFoundError();
    return { result, events: [] };
  }
}
