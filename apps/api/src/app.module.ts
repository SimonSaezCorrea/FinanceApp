import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { APP_INTERCEPTOR } from "@nestjs/core";

import { BankAccountModule } from "./domains/bank-account/bank-account.module";
import { CreditStatementModule } from "./domains/credit-statement/credit-statement.module";
import { UserModule } from "./domains/user/user.module";
import { DebtModule } from "./domains/debt/debt.module";
import { HealthModule } from "./domains/health/health.module";
import { IdempotencyRecordModule } from "./domains/idempotency-record/idempotency-record.module";
import { ImportModule } from "./domains/import/import.module";
import { InstallmentPlanModule } from "./domains/installment-plan/installment-plan.module";
import { RecurringExpenseModule } from "./domains/recurring-expense/recurring-expense.module";
import { CountryModule } from "./domains/country/country.module";
import { ExchangeRateModule } from "./domains/exchange-rate/exchange-rate.module";
import { CategoryModule } from "./domains/category/category.module";
import { CustomFieldModule } from "./domains/custom-field/custom-field.module";
import { MovementTemplateModule } from "./domains/movement-template/movement-template.module";
import { SupportMessageModule } from "./domains/support-message/support-message.module";
import { CurrencyModule } from "./domains/currency/currency.module";
import { FinancialInstitutionModule } from "./domains/financial-institution/financial-institution.module";
import { SavingsGoalModule } from "./domains/savings-goal/savings-goal.module";
import { TransactionModule } from "./domains/transaction/transaction.module";
import { TransactionAttachmentModule } from "./domains/transaction-attachment/transaction-attachment.module";
import { WalletItemDashboardModule } from "./domains/wallet-item-dashboard/wallet-item-dashboard.module";
import { HandlerLoggingInterceptor } from "./infra/cqrs/handler-logging.interceptor";
import { CronModule } from "./infra/cron/cron.module";
import { EmailModule } from "./infra/email/email.module";
import { PrismaModule } from "./infra/prisma/prisma.module";

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    PrismaModule,
    EmailModule,
    HealthModule,
    IdempotencyRecordModule,
    UserModule,
    BankAccountModule,
    CreditStatementModule,
    TransactionModule,
    TransactionAttachmentModule,
    CustomFieldModule,
    MovementTemplateModule,
    SupportMessageModule,
    InstallmentPlanModule,
    DebtModule,
    SavingsGoalModule,
    ImportModule,
    RecurringExpenseModule,
    WalletItemDashboardModule,
    CountryModule,
    ExchangeRateModule,
    CategoryModule,
    CurrencyModule,
    FinancialInstitutionModule,
    CronModule,
  ],
  // Decorator (FR-013): logging/timing around every command/query dispatch,
  // applied once here instead of inside any handler.
  providers: [{ provide: APP_INTERCEPTOR, useClass: HandlerLoggingInterceptor }],
})
export class AppModule {}
