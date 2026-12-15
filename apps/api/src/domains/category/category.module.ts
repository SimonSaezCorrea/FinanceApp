import { Module } from "@nestjs/common";
import { CqrsModule } from "@nestjs/cqrs";
import { JwtModule } from "@nestjs/jwt";

import { JwtAuthGuard } from "../../infra/auth/jwt-auth.guard";
import { CategoryPreferenceDataModule } from "../category-preference/category-preference.data.module";
import { InstallmentPlanDataModule } from "../installment-plan/installment-plan.data.module";
import { MovementTemplateDataModule } from "../movement-template/movement-template.data.module";
import { RecurringExpenseDataModule } from "../recurring-expense/recurring-expense.data.module";
import { TransactionDataModule } from "../transaction/transaction.data.module";
import { CategoryUsageService } from "./application/category-usage.service";
import { CreateCategoryHandler } from "./application/commands/create-category.handler";
import { RemoveCategoryHandler } from "./application/commands/remove-category.handler";
import { UpdateCategoryPreferenceHandler } from "./application/commands/update-category-preference.handler";
import { UpdateCategoryHandler } from "./application/commands/update-category.handler";
import { GetCategoryDeletionImpactQueryHandler } from "./application/queries/get-category-deletion-impact.handler";
import { ListCategoriesQueryHandler } from "./application/queries/list-categories.handler";
import { CategoryDataModule } from "./category.data.module";
import { CATEGORY_REPOSITORY } from "./domain/ports/category.repository.port";
import { PrismaCategoryRepository } from "./infrastructure/prisma-category.repository";
import { CategoriesController } from "./presentation/categories.controller";

/**
 * Orchestration module for the `category` table: the global catalogue plus each
 * person's own categories (specs/044). What uses a category is read and moved only
 * through the other tables' own usage ports.
 */
@Module({
  imports: [
    CqrsModule,
    JwtModule.register({}),
    CategoryDataModule,
    CategoryPreferenceDataModule,
    TransactionDataModule,
    InstallmentPlanDataModule,
    RecurringExpenseDataModule,
    MovementTemplateDataModule,
  ],
  controllers: [CategoriesController],
  providers: [
    ListCategoriesQueryHandler,
    GetCategoryDeletionImpactQueryHandler,
    CreateCategoryHandler,
    UpdateCategoryHandler,
    UpdateCategoryPreferenceHandler,
    RemoveCategoryHandler,
    CategoryUsageService,
    { provide: CATEGORY_REPOSITORY, useClass: PrismaCategoryRepository },
    JwtAuthGuard,
  ],
})
export class CategoryModule {}
