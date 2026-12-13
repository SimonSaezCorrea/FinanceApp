import { Inject, Injectable } from "@nestjs/common";
import { QueryHandler } from "@nestjs/cqrs";

import type { accounts } from "@finance/contracts";

import { BaseQueryHandler } from "../../../../infra/cqrs/base-query.handler";
import {
  CREDIT_STATEMENT_LOOKUP,
  type CreditStatementLookupPort,
} from "../../../credit-statement/domain/ports/credit-statement-lookup.port";
import {
  INSTALLMENT_PLAN_REPOSITORY,
  type InstallmentPlanRepositoryPort,
} from "../../../installment-plan/domain/ports/installment-plan.repository.port";
import {
  SAVINGS_ENTRY_REPOSITORY,
  type SavingsEntryRepositoryPort,
} from "../../../savings-entry/domain/ports/savings-entry.repository.port";
import {
  TRANSACTION_SUMS_REPOSITORY,
  type TransactionSumsRepositoryPort,
} from "../../../transaction/domain/ports/transaction-sums.repository.port";
import type { BankAccount } from "../../domain/bank-account.aggregate";
import {
  BANK_ACCOUNT_REPOSITORY,
  type BankAccountRepositoryPort,
} from "../../domain/ports/bank-account.repository.port";
import { accountsToDtos } from "./account-dto.mapper";
import { ListAccountsQuery } from "./list-accounts.query";

@Injectable()
@QueryHandler(ListAccountsQuery)
export class ListAccountsQueryHandler extends BaseQueryHandler<
  ListAccountsQuery,
  accounts.BankAccount[],
  BankAccount[]
> {
  constructor(
    @Inject(BANK_ACCOUNT_REPOSITORY) private readonly accountRepo: BankAccountRepositoryPort,
    @Inject(TRANSACTION_SUMS_REPOSITORY) private readonly sumsRepo: TransactionSumsRepositoryPort,
    @Inject(INSTALLMENT_PLAN_REPOSITORY) private readonly plansRepo: InstallmentPlanRepositoryPort,
    @Inject(CREDIT_STATEMENT_LOOKUP) private readonly statements: CreditStatementLookupPort,
    @Inject(SAVINGS_ENTRY_REPOSITORY) private readonly savingsEntries: SavingsEntryRepositoryPort,
  ) {
    super();
  }

  protected async loadContext(query: ListAccountsQuery): Promise<BankAccount[]> {
    const where = query.filters.status
      ? {
          status: (query.filters.status === "active"
            ? "ACTIVE"
            : "INACTIVE") as accounts.AccountStatus,
        }
      : {};
    return this.accountRepo.listByUser(query.userId, where);
  }

  protected async handle(
    query: ListAccountsQuery,
    rows: BankAccount[],
  ): Promise<accounts.BankAccount[]> {
    const dtos = await accountsToDtos(
      this.sumsRepo,
      query.userId,
      rows,
      this.plansRepo,
      this.statements,
    );
    const reserved = await this.savingsEntries.reservedByAccount(query.userId);
    return dtos.map((d) => ({ ...d, savingsReservations: reserved.get(d.id) ?? [] }));
  }
}
