import { Inject, Injectable } from "@nestjs/common";
import { CommandHandler, EventBus } from "@nestjs/cqrs";

import { BaseCommandHandler, type HandleResult } from "../../../../infra/cqrs/base-command.handler";
import { PrismaService } from "../../../../infra/prisma/prisma.service";
import { CustomCategory } from "../../domain/custom-category.aggregate";
import { CategoryReplacementInvalidError, OwnCategoryNotFoundError } from "../../domain/errors";
import { CATEGORY_LOOKUP, type CategoryLookupPort } from "../../domain/ports/category-lookup.port";
import {
  CATEGORY_REPOSITORY,
  type CategoryRepositoryPort,
} from "../../domain/ports/category.repository.port";
import { CategoryUsageService, type CategoryUsage } from "../category-usage.service";
import { RemoveCategoryCommand } from "./category.commands";

interface Context {
  usage: CategoryUsage;
}

/**
 * Deletes one of the person's own categories, moving what used it to another one or
 * to none (FR-006/007). One transaction: lock the row, reassign in the four tables,
 * delete — so the FK's `SetNull` never decides where things land. Retry safety (form
 * (a)): the row is terminal; a repeat finds nothing and answers `CATEGORY_NOT_FOUND`,
 * and concurrent repeats wait on the lock, so nothing is reassigned twice.
 */
@Injectable()
@CommandHandler(RemoveCategoryCommand)
export class RemoveCategoryHandler extends BaseCommandHandler<
  RemoveCategoryCommand,
  void,
  Context
> {
  constructor(
    eventBus: EventBus,
    private readonly prisma: PrismaService,
    @Inject(CATEGORY_REPOSITORY) private readonly repo: CategoryRepositoryPort,
    @Inject(CATEGORY_LOOKUP) private readonly lookup: CategoryLookupPort,
    private readonly usage: CategoryUsageService,
  ) {
    super(eventBus);
  }

  protected async loadContext(command: RemoveCategoryCommand): Promise<Context> {
    const { userId, id, input } = command;
    if (!(await this.repo.findOwn(userId, id))) throw new OwnCategoryNotFoundError();
    const used = await this.usage.usageOf(userId, id);
    const target = input.replaceWith;
    if (target) {
      if (target === id) throw new CategoryReplacementInvalidError();
      const ref = await this.lookup.findById(userId, target);
      // One it can see, that a person may pick, and that fits every type it takes over.
      if (!ref || !CustomCategory.kindFits(ref.kind, used))
        throw new CategoryReplacementInvalidError();
    }
    return { usage: used };
  }

  protected async handle(command: RemoveCategoryCommand): Promise<HandleResult<void>> {
    const { userId, id, input } = command;
    await this.prisma.$transaction(async (tx) => {
      if (!(await this.repo.lockOwnWithTx(tx, userId, id))) throw new OwnCategoryNotFoundError();
      await this.usage.reassignWithTx(tx, userId, id, input.replaceWith);
      await this.repo.deleteOwnWithTx(tx, userId, id);
    });
    return { result: undefined, events: [] };
  }
}
