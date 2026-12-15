import { Inject, Injectable } from "@nestjs/common";
import { CommandHandler, EventBus } from "@nestjs/cqrs";

import { reference } from "@finance/contracts";

import { BaseCommandHandler, type HandleResult } from "../../../../infra/cqrs/base-command.handler";
import { CustomCategory, type PlannedCategory } from "../../domain/custom-category.aggregate";
import { CategoryLimitReachedError, CategoryNameTakenError } from "../../domain/errors";
import {
  CATEGORY_REPOSITORY,
  type CategoryRepositoryPort,
} from "../../domain/ports/category.repository.port";
import { CreateCategoryCommand } from "./category.commands";

/**
 * Creates one of the person's own categories (specs/044 FR-001). Retry safety
 * (Principle VII, form (b)): the unique `(userId, nameKey)` makes a replay answer
 * `CATEGORY_NAME_TAKEN` instead of creating a second one; the cap is counted
 * under a per-person lock.
 */
@Injectable()
@CommandHandler(CreateCategoryCommand)
export class CreateCategoryHandler extends BaseCommandHandler<
  CreateCategoryCommand,
  reference.Category,
  PlannedCategory
> {
  constructor(
    eventBus: EventBus,
    @Inject(CATEGORY_REPOSITORY) private readonly repo: CategoryRepositoryPort,
  ) {
    super(eventBus);
  }

  protected async loadContext(command: CreateCategoryCommand): Promise<PlannedCategory> {
    return CustomCategory.planCreation(command.userId, command.input);
  }

  protected async handle(
    _command: CreateCategoryCommand,
    plan: PlannedCategory,
  ): Promise<HandleResult<reference.Category>> {
    const created = await this.repo.createOwn(plan, reference.CUSTOM_CATEGORY_LIMIT);
    if (created.status === "LIMIT") throw new CategoryLimitReachedError();
    if (created.status === "TAKEN") throw new CategoryNameTakenError();
    return { result: created.category, events: [] };
  }
}
