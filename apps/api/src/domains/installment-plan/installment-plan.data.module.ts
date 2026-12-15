import { INSTALLMENT_PLAN_CATEGORY_USAGE } from "./domain/ports/category-usage.port";
import { PrismaInstallmentPlanCategoryUsageRepository } from "./infrastructure/prisma-installment-plan-category-usage.repository";
import { Module } from "@nestjs/common";

import { InstallmentPaymentDataModule } from "../installment-payment/installment-payment.data.module";
import { INSTALLMENT_PLAN_CURRENCY_USAGE } from "./domain/ports/currency-usage-lookup.port";
import { INSTALLMENT_PLAN_REPOSITORY } from "./domain/ports/installment-plan.repository.port";
import { PrismaInstallmentPlanCurrencyUsageLookupRepository } from "./infrastructure/prisma-installment-plan-currency-usage-lookup.repository";
import { PrismaInstallmentPlanRepository } from "./infrastructure/prisma-installment-plan.repository";

/**
 * Leaf data module for the `installment-plan` table: the aggregate's port→adapter
 * binding plus the child-table leaf its adapter composes (`installment-payment`,
 * which holds the schedule rows).
 *
 * Split out of `InstallmentPlanModule` (the orchestration side) so `credit-statement`
 * can reach the plan repository — closing a billing period must stamp the instalments
 * it charges — without importing this domain's controller and handlers. Importing the
 * orchestration module instead would put orchestration inside orchestration and make
 * the graph cyclic, which is exactly what Constitution VI's leaf rule prevents.
 */
@Module({
  imports: [InstallmentPaymentDataModule],
  providers: [
    {
      provide: INSTALLMENT_PLAN_CATEGORY_USAGE,
      useClass: PrismaInstallmentPlanCategoryUsageRepository,
    },
    { provide: INSTALLMENT_PLAN_REPOSITORY, useClass: PrismaInstallmentPlanRepository },
    {
      provide: INSTALLMENT_PLAN_CURRENCY_USAGE,
      useClass: PrismaInstallmentPlanCurrencyUsageLookupRepository,
    },
  ],
  exports: [
    INSTALLMENT_PLAN_CATEGORY_USAGE,
    INSTALLMENT_PLAN_REPOSITORY,
    INSTALLMENT_PLAN_CURRENCY_USAGE,
  ],
})
export class InstallmentPlanDataModule {}
