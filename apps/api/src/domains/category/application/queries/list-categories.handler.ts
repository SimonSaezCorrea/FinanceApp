import { Inject, Injectable } from "@nestjs/common";
import { QueryHandler } from "@nestjs/cqrs";

import type { reference } from "@finance/contracts";

import { BaseQueryHandler } from "../../../../infra/cqrs/base-query.handler";
import {
  CATEGORY_REPOSITORY,
  type CategoryRepositoryPort,
} from "../../domain/ports/category.repository.port";
import { CategoryUsageService } from "../category-usage.service";
import { ListCategoriesQuery } from "./list-categories.query";

@Injectable()
@QueryHandler(ListCategoriesQuery)
export class ListCategoriesQueryHandler extends BaseQueryHandler<
  ListCategoriesQuery,
  reference.Category[]
> {
  constructor(
    @Inject(CATEGORY_REPOSITORY) private readonly repo: CategoryRepositoryPort,
    private readonly usage: CategoryUsageService,
  ) {
    super();
  }

  protected async loadContext(): Promise<void> {
    // Nothing to load ahead of the query itself.
  }

  protected async handle(query: ListCategoriesQuery): Promise<reference.Category[]> {
    const categories = await this.repo.findAll(query.userId);
    const counts = await this.usage.countsByCategory(query.userId);
    return categories.map((c) => ({ ...c, usageCount: counts[c.id] ?? 0 }));
  }
}
