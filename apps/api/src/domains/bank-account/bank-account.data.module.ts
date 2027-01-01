import { Module } from "@nestjs/common";

import { BillingSettingsDataModule } from "../billing-settings/billing-settings.data.module";
import { AccountCreditLimitDataModule } from "../account-credit-limit/account-credit-limit.data.module";
import { CardAccountDataModule } from "../card-account/card-account.data.module";
import { FinancialInstitutionDataModule } from "../financial-institution/financial-institution.data.module";
import { BANK_ACCOUNT_LOOKUP } from "./domain/ports/bank-account-lookup.port";
import { CASH_BALANCE_LOOKUP } from "./domain/ports/cash-balance-lookup.port";
import { BANK_ACCOUNT_REPOSITORY } from "./domain/ports/bank-account.repository.port";
import { BANK_ACCOUNT_CURRENCY_USAGE } from "./domain/ports/currency-usage-lookup.port";
import { PrismaBankAccountCurrencyUsageLookupRepository } from "./infrastructure/prisma-bank-account-currency-usage-lookup.repository";
import { PrismaBankAccountLookupRepository } from "./infrastructure/prisma-bank-account-lookup.repository";
import { PrismaBankAccountRepository } from "./infrastructure/prisma-bank-account.repository";

/**
 * Leaf data module for the `bank-account` table: the aggregate's port→adapter
 * binding plus the child-table leaves its adapter composes. Split out of
 * `BankAccountModule` (the orchestration side) so other domains —
 * `credit-statement`, and later `transaction`/`wallet-item-dashboard` — can
 * depend on the account repository without importing its controller/handlers,
 * which is what keeps the module graph acyclic.
 */
@Module({
  imports: [
    CardAccountDataModule,
    BillingSettingsDataModule,
    FinancialInstitutionDataModule,
    AccountCreditLimitDataModule,
  ],
  providers: [
    { provide: BANK_ACCOUNT_REPOSITORY, useClass: PrismaBankAccountRepository },
    { provide: BANK_ACCOUNT_LOOKUP, useClass: PrismaBankAccountLookupRepository },
    { provide: CASH_BALANCE_LOOKUP, useClass: PrismaBankAccountLookupRepository },
    {
      provide: BANK_ACCOUNT_CURRENCY_USAGE,
      useClass: PrismaBankAccountCurrencyUsageLookupRepository,
    },
  ],
  exports: [
    BANK_ACCOUNT_REPOSITORY,
    BANK_ACCOUNT_LOOKUP,
    CASH_BALANCE_LOOKUP,
    BANK_ACCOUNT_CURRENCY_USAGE,
  ],
})
export class BankAccountDataModule {}
