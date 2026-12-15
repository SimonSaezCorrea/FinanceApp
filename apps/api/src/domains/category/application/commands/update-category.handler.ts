import { Inject, Injectable } from "@nestjs/common";
import { CommandHandler, EventBus } from "@nestjs/cqrs";

import type { reference } from "@finance/contracts";

import { BaseCommandHandler, type HandleResult } from "../../../../infra/cqrs/base-command.handler";
import { CustomCategory } from "../../domain/custom-category.aggregate";
import {
  CategoryKindInUseError,
  CategoryNameTakenError,
  OwnCategoryNotFoundError,
} from "../../domain/errors";
import {
  CATEGORY_REPOSITORY,
  type CategoryRepositoryPort,
} from "../../domain/ports/category.repository.port";
import { CategoryUsageService } from "../category-usage.service";
import { UpdateCategoryCommand } from "./category.commands";

/**
 * Edits name, icon and/or type of one of the person's own categories (FR-004/005).
 * Retry safety (form (a)): the patch is an absolute state, repeating it changes nothing.
 * A type change that would leave a row with a category of the wrong type is refused.
 */
@Injectable()
@CommandHandler(UpdateCategoryCommand)
export class UpdateCategoryHandler extends BaseCommandHandler<
  UpdateCategoryCommand,
  reference.Category,
  reference.Category
> {
  constructor(
    eventBus: EventBus,
    @Inject(CATEGORY_REPOSITORY) private readonly repo: CategoryRepositoryPort,
    private readonly usage: CategoryUsageService,
  ) {
    super(eventBus);
  }

  protected async loadContext(command: UpdateCategoryCommand): Promise<reference.Category> {
    const own = await this.repo.findOwn(command.userId, command.id);
    if (!own) throw new OwnCategoryNotFoundError();
    return own;
  }

  protected async handle(
    command: UpdateCategoryCommand,
    current: reference.Category,
  ): Promise<HandleResult<reference.Category>> {
    const { patch } = command;
    if (patch.kind && patch.kind !== current.kind) {
      const used = await this.usage.usageOf(command.userId, command.id);
      if (!CustomCategory.kindFits(patch.kind, used)) throw new CategoryKindInUseError();
    }
    const result = await this.repo.updateOwn(command.userId, command.id, {
      ...(patch.name !== undefined
        ? { name: patch.name, nameKey: CustomCategory.keyFor(patch.name) }
        : {}),
      ...(patch.icon !== undefined ? { icon: patch.icon } : {}),
      ...(patch.kind !== undefined ? { kind: patch.kind } : {}),
    });
    if (result.status === "NOT_FOUND") throw new OwnCategoryNotFoundError();
    if (result.status === "TAKEN") throw new CategoryNameTakenError();
    return { result: result.category, events: [] };
  }
}
