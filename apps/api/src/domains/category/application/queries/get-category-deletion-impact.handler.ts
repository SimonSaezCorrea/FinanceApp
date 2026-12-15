import { Inject, Injectable } from "@nestjs/common";
import { QueryHandler } from "@nestjs/cqrs";

import type { reference } from "@finance/contracts";

import { BaseQueryHandler } from "../../../../infra/cqrs/base-query.handler";
import { OwnCategoryNotFoundError } from "../../domain/errors";
import {
  CATEGORY_REPOSITORY,
  type CategoryRepositoryPort,
} from "../../domain/ports/category.repository.port";
import { CategoryUsageService } from "../category-usage.service";
import { GetCategoryDeletionImpactQuery } from "./list-categories.query";

@Injectable()
@QueryHandler(GetCategoryDeletionImpactQuery)
export class GetCategoryDeletionImpactQueryHandler extends BaseQueryHandler<
  GetCategoryDeletionImpactQuery,
  reference.CategoryDeletionImpact
> {
  constructor(
    @Inject(CATEGORY_REPOSITORY) private readonly repo: CategoryRepositoryPort,
    private readonly usage: CategoryUsageService,
  ) {
    super();
  }

  protected async loadContext(): Promise<void> {}

  protected async handle(
    query: GetCategoryDeletionImpactQuery,
  ): Promise<reference.CategoryDeletionImpact> {
    if (!(await this.repo.findOwn(query.userId, query.id))) throw new OwnCategoryNotFoundError();
    const u = await this.usage.usageOf(query.userId, query.id);
    return {
      transactions: u.transactions,
      installmentPlans: u.installmentPlans,
      recurring: u.recurring,
      templates: u.templates,
      hasExpense: u.expense > 0,
      hasIncome: u.income > 0,
    };
  }
}
