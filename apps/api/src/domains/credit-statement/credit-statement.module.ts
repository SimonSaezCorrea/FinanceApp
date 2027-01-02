import { Module } from "@nestjs/common";
import { CqrsModule } from "@nestjs/cqrs";
import { JwtModule } from "@nestjs/jwt";

import { CategoryDataModule } from "../category/category.data.module";
import { JwtAuthGuard } from "../../infra/auth/jwt-auth.guard";
import { BillingSettingsDataModule } from "../billing-settings/billing-settings.data.module";
import { BankAccountDataModule } from "../bank-account/bank-account.data.module";
import { IdempotencyRecordDataModule } from "../idempotency-record/idempotency-record.data.module";
import { InstallmentPlanDataModule } from "../installment-plan/installment-plan.data.module";
import { TransactionDataModule } from "../transaction/transaction.data.module";
import { SyncStatementHandler } from "./application/commands/sync-statement.handler";
import { UpdateStatementDatesHandler } from "./application/commands/update-statement-dates.handler";
import { UpdateStatementPaymentHandler } from "./application/commands/update-statement-payment.handler";
import { GenerateScheduledStatementsHandler } from "./application/commands/generate-scheduled-statements.handler";
import { GenerateStatementsHandler } from "./application/commands/generate-statements.handler";
import { PayCreditStatementHandler } from "./application/commands/pay-credit-statement.handler";
import { PayDueStatementsHandler } from "./application/commands/pay-due-statements.handler";
import { SetAutoPayHandler } from "./application/commands/set-auto-pay.handler";
import { SetStatementAutoPayHandler } from "./application/commands/set-statement-auto-pay.handler";
import { PrepayOpenPeriodHandler } from "./application/commands/prepay-open-period.handler";
import { TransferStatementHandler } from "./application/commands/transfer-statement.handler";
import { UndoStatementPaymentHandler } from "./application/commands/undo-statement-payment.handler";
import { UndoTransferStatementHandler } from "./application/commands/undo-transfer-statement.handler";
import { LogStatementPaidListener } from "./application/events/log-statement-paid.listener";
import { ListCreditStatementsQueryHandler } from "./application/queries/list-credit-statements.handler";
import { CreditStatementDataModule } from "./credit-statement.data.module";
import { CreditStatementsController } from "./presentation/credit-statements.controller";

const commandHandlers = [
  PayCreditStatementHandler,
  PrepayOpenPeriodHandler,
  PayDueStatementsHandler,
  SetAutoPayHandler,
  SetStatementAutoPayHandler,
  TransferStatementHandler,
  UndoTransferStatementHandler,
  UndoStatementPaymentHandler,
  GenerateStatementsHandler,
  GenerateScheduledStatementsHandler,
  SyncStatementHandler,
  UpdateStatementPaymentHandler,
  UpdateStatementDatesHandler,
];

/**
 * Orchestration module for the `credit-statement` table: billing periods, their
 * generation and payment. Depends on `bank-account`'s DATA module (it must load
 * and adjust the account's credit pool) — never on its orchestration module, so
 * the graph stays acyclic.

 */
@Module({
  imports: [
    CqrsModule,
    JwtModule.register({}),
    CategoryDataModule,
    CreditStatementDataModule,
    BankAccountDataModule,
    BillingSettingsDataModule,
    IdempotencyRecordDataModule,
    TransactionDataModule,
    // Closing a period stamps the instalments it charges (spec 014) — the leaf, not
    // the plan's orchestration module, so the graph stays acyclic (research.md R3).
    InstallmentPlanDataModule,
  ],
  controllers: [CreditStatementsController],
  providers: [
    ...commandHandlers,
    ListCreditStatementsQueryHandler,
    LogStatementPaidListener,
    JwtAuthGuard,
  ],
})
export class CreditStatementModule {}
