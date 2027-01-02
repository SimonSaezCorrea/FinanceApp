import { Inject, Injectable } from "@nestjs/common";
import { QueryHandler } from "@nestjs/cqrs";

import type { transactions } from "@finance/contracts";

import { BaseQueryHandler } from "../../../../infra/cqrs/base-query.handler";
import {
  CASH_BALANCE_LOOKUP,
  type CashBalanceLookupPort,
} from "../../../bank-account/domain/ports/cash-balance-lookup.port";
import {
  CARD_ACCOUNT_REPOSITORY,
  type CardAccountRepositoryPort,
} from "../../../card-account/domain/ports/card-account.repository.port";
import {
  CREDIT_STATEMENT_LOOKUP,
  type CreditStatementLookupPort,
} from "../../../credit-statement/domain/ports/credit-statement-lookup.port";
import {
  TRANSACTION_FIELD_VALUE_REPOSITORY,
  type TransactionFieldValueRepositoryPort,
} from "../../../transaction-field-value/domain/ports/transaction-field-value.repository.port";
import { TransactionNotFoundError } from "../../domain/errors";
import type { Transaction } from "../../domain/transaction.aggregate";
import {
  TRANSACTION_REPOSITORY,
  type TransactionRepositoryPort,
} from "../../domain/ports/transaction.repository.port";
import {
  LATER_CASH_LOOKUP,
  type LaterCashLookupPort,
} from "../../domain/ports/later-cash-lookup.port";
import { balancesAfter } from "./balances-after";
import { GetTransactionQuery } from "./get-transaction.query";

@Injectable()
@QueryHandler(GetTransactionQuery)
export class GetTransactionQueryHandler extends BaseQueryHandler<
  GetTransactionQuery,
  transactions.Transaction,
  Transaction
> {
  constructor(
    @Inject(TRANSACTION_REPOSITORY) private readonly repo: TransactionRepositoryPort,
    @Inject(CREDIT_STATEMENT_LOOKUP) private readonly statements: CreditStatementLookupPort,
    @Inject(TRANSACTION_FIELD_VALUE_REPOSITORY)
    private readonly fieldValues: TransactionFieldValueRepositoryPort,
    @Inject(CARD_ACCOUNT_REPOSITORY) private readonly cards: CardAccountRepositoryPort,
    @Inject(CASH_BALANCE_LOOKUP) private readonly balances: CashBalanceLookupPort,
    @Inject(LATER_CASH_LOOKUP) private readonly laterCash: LaterCashLookupPort,
  ) {
    super();
  }

  protected async loadContext(query: GetTransactionQuery): Promise<Transaction> {
    const row = await this.repo.findOne(query.userId, query.id);
    if (!row) throw new TransactionNotFoundError();
    return row;
  }

  protected async handle(
    query: GetTransactionQuery,
    row: Transaction,
  ): Promise<transactions.Transaction> {
    const values = await this.fieldValues.listForTransactions(query.userId, [row.id]);
    const base = row.toContract();
    const after = await balancesAfter(
      { balances: this.balances, cards: this.cards, laterCash: this.laterCash },
      query.userId,
      [base],
    );
    const dto = {
      ...base,
      customFields: values.get(row.id) ?? {},
      balanceAfter: after.get(row.id) ?? null,
      automaticPayment: (await this.statements.autoPaymentIds([row.id])).has(row.id),
    };
    const info = (await this.statements.paymentInfoFor([dto.id])).get(dto.id);
    const transferred = (await this.statements.transferInfoFor([dto.id])).get(dto.id);
    const withPayment = info
      ? { ...dto, paidStatementId: info.statementId, paidStatementAccountId: info.accountId }
      : dto;
    return transferred ? { ...withPayment, transferStatementId: transferred } : withPayment;
  }
}
