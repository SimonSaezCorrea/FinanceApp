import { PrismaCategoryPreferenceRepository } from "../../../src/domains/category-preference/infrastructure/prisma-category-preference.repository";
import { PrismaAccountCreditLimitRepository } from "../../../src/domains/account-credit-limit/infrastructure/prisma-account-credit-limit.repository";
import { PrismaBankAccountRepository } from "../../../src/domains/bank-account/infrastructure/prisma-bank-account.repository";
import { PrismaBillingSettingsRepository } from "../../../src/domains/billing-settings/infrastructure/prisma-billing-settings.repository";
import { PrismaCategoryRepository } from "../../../src/domains/category/infrastructure/prisma-category.repository";
import { PrismaCardAccountRepository } from "../../../src/domains/card-account/infrastructure/prisma-card-account.repository";
import { PrismaCardLimitRepository } from "../../../src/domains/card-limit/infrastructure/prisma-card-limit.repository";
import { PrismaExchangeRateRepository } from "../../../src/domains/exchange-rate/infrastructure/prisma-exchange-rate.repository";
import { PrismaIdempotencyRecordRepository } from "../../../src/domains/idempotency-record/infrastructure/prisma-idempotency-record.repository";
import { PrismaInstallmentPaymentRepository } from "../../../src/domains/installment-payment/infrastructure/prisma-installment-payment.repository";
import { PrismaInstallmentPlanRepository } from "../../../src/domains/installment-plan/infrastructure/prisma-installment-plan.repository";
import type { IpGeolocationCacheRepositoryPort } from "../../../src/domains/ip-geolocation-cache/domain/ports/ip-geolocation-cache.repository.port";
import { PrismaCreditStatementRepository } from "../../../src/domains/credit-statement/infrastructure/prisma-credit-statement.repository";
import { PrismaFinancialInstitutionLookupRepository } from "../../../src/domains/financial-institution/infrastructure/prisma-financial-institution-lookup.repository";
import { PrismaTransactionSumsRepository } from "../../../src/domains/transaction/infrastructure/prisma-transaction-sums.repository";
import { PrismaTransactionWriterRepository } from "../../../src/domains/transaction/infrastructure/prisma-transaction-writer.repository";
import { PrismaCountryIdentifierTypeRepository } from "../../../src/domains/country-identifier-type/infrastructure/prisma-country-identifier-type.repository";
import { PrismaCountryRepository } from "../../../src/domains/country/infrastructure/prisma-country.repository";
import { PrismaCountryLookupRepository } from "../../../src/domains/country/infrastructure/prisma-country-lookup.repository";
import { PrismaMfaRecoveryCodeRepository } from "../../../src/domains/mfa-recovery-code/infrastructure/prisma-mfa-recovery-code.repository";
import { PrismaUserRepository } from "../../../src/domains/user/infrastructure/prisma-user.repository";
import { ConfigService } from "@nestjs/config";
import { PrismaWalletItemRepository } from "../../../src/domains/wallet-item-dashboard/infrastructure/prisma-wallet-item.repository";
import type { PrismaService } from "../../../src/infra/prisma/prisma.service";

/**
 * Composition helpers for the integration tier. Since each table owns its own
 * adapter, a `BankAccount` repository is now a small graph of them (cards →
 * limits, billing settings, institution lookup) — wiring it by hand in every
 * spec would be noise, and Nest's DI does exactly this in production.
 */
export function buildIdempotencyRecordRepo(
  prisma: PrismaService,
): PrismaIdempotencyRecordRepository {
  return new PrismaIdempotencyRecordRepository(prisma);
}

/** For specs constructing `GeoIpLookup` directly with no `IPINFO_TOKEN` in their `ConfigService`
 * fixture — the cache is never actually touched in that path, so a real adapter is unnecessary
 * ceremony; this satisfies the constructor's required second argument. */
export function noopIpGeolocationCacheRepo(): IpGeolocationCacheRepositoryPort {
  return {
    findFreshByIp: async () => null,
    upsert: async () => {},
    deleteExpired: async () => 0,
  };
}

export function buildBankAccountRepo(prisma: PrismaService): PrismaBankAccountRepository {
  const cards = new PrismaCardAccountRepository(prisma, new PrismaCardLimitRepository(prisma));
  return new PrismaBankAccountRepository(
    prisma,
    cards,
    new PrismaBillingSettingsRepository(prisma),
    new PrismaFinancialInstitutionLookupRepository(prisma),
    new PrismaAccountCreditLimitRepository(prisma),
  );
}

export function buildCardAccountRepo(prisma: PrismaService): PrismaCardAccountRepository {
  return new PrismaCardAccountRepository(prisma, new PrismaCardLimitRepository(prisma));
}

export function buildCreditStatementRepo(prisma: PrismaService): PrismaCreditStatementRepository {
  return new PrismaCreditStatementRepository(
    prisma,
    new PrismaTransactionSumsRepository(prisma),
    buildInstallmentPlanRepo(prisma),
  );
}

export function buildTransactionSumsRepo(prisma: PrismaService): PrismaTransactionSumsRepository {
  return new PrismaTransactionSumsRepository(prisma);
}

export function buildTransactionWriterRepo(
  prisma: PrismaService,
): PrismaTransactionWriterRepository {
  return new PrismaTransactionWriterRepository(prisma);
}

export function buildInstallmentPlanRepo(prisma: PrismaService): PrismaInstallmentPlanRepository {
  return new PrismaInstallmentPlanRepository(
    prisma,
    new PrismaInstallmentPaymentRepository(prisma),
  );
}

export function buildUserRepo(prisma: PrismaService): PrismaUserRepository {
  return new PrismaUserRepository(
    prisma,
    new ConfigService(),
    new PrismaCountryLookupRepository(prisma),
  );
}

export function buildMfaRecoveryCodeRepo(prisma: PrismaService): PrismaMfaRecoveryCodeRepository {
  return new PrismaMfaRecoveryCodeRepository(prisma);
}

export function buildWalletItemRepo(prisma: PrismaService): PrismaWalletItemRepository {
  const cards = new PrismaCardAccountRepository(prisma, new PrismaCardLimitRepository(prisma));
  return new PrismaWalletItemRepository(prisma, buildBankAccountRepo(prisma), cards);
}

export function buildCountryRepo(prisma: PrismaService): PrismaCountryRepository {
  return new PrismaCountryRepository(prisma, new PrismaCountryIdentifierTypeRepository(prisma));
}

/** The real category catalogue adapter (reads the seeded `category` table). */
export function buildCategoryLookup(prisma: PrismaService): PrismaCategoryRepository {
  return new PrismaCategoryRepository(prisma, new PrismaCategoryPreferenceRepository(prisma));
}

/** The id of a seeded catalogue category, by code — specs that write a category
 * need a real FK, not a label. */
export async function categoryIdFor(prisma: PrismaService, code: string): Promise<string> {
  const row = await prisma.category.findUnique({ where: { code }, select: { id: true } });
  if (!row) throw new Error(`Category "${code}" is not seeded — run the seed first`);
  return row.id;
}

/** The real `exchange-rate` adapter (a single table, no graph to compose). */
export function buildExchangeRateRepo(prisma: PrismaService): PrismaExchangeRateRepository {
  return new PrismaExchangeRateRepository(prisma);
}
