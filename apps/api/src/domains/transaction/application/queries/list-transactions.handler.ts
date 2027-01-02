import { Inject, Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { QueryHandler } from "@nestjs/cqrs";

import { transactions } from "@finance/contracts";

import { getCursorSigningSecret } from "../../../../infra/config/cursor.config";
import { BaseQueryHandler } from "../../../../infra/cqrs/base-query.handler";
import {
  CASH_BALANCE_LOOKUP,
  type CashBalanceLookupPort,
} from "../../../bank-account/domain/ports/cash-balance-lookup.port";
import {
  CREDIT_STATEMENT_LOOKUP,
  type CreditStatementLookupPort,
} from "../../../credit-statement/domain/ports/credit-statement-lookup.port";
import {
  CARD_ACCOUNT_REPOSITORY,
  type CardAccountRepositoryPort,
} from "../../../card-account/domain/ports/card-account.repository.port";
import {
  CUSTOM_FIELD_REPOSITORY,
  type CustomFieldRepositoryPort,
} from "../../../custom-field/domain/ports/custom-field.repository.port";
import {
  TRANSACTION_FIELD_VALUE_REPOSITORY,
  type TransactionFieldValueRepositoryPort,
} from "../../../transaction-field-value/domain/ports/transaction-field-value.repository.port";
import {
  TRANSACTION_REPOSITORY,
  type TransactionListFilter,
  type TransactionRepositoryPort,
} from "../../domain/ports/transaction.repository.port";
import {
  LATER_CASH_LOOKUP,
  type LaterCashLookupPort,
} from "../../domain/ports/later-cash-lookup.port";
import { balancesAfter } from "./balances-after";
import { ListTransactionsQuery } from "./list-transactions.query";
import { decodeCursor, encodeCursor } from "./transaction-cursor";
import { resolveListFilter } from "./transaction-list-filter";

@Injectable()
@QueryHandler(ListTransactionsQuery)
export class ListTransactionsQueryHandler extends BaseQueryHandler<
  ListTransactionsQuery,
  transactions.TransactionPage,
  TransactionListFilter
> {
  private readonly cursorSecret: string;

  constructor(
    @Inject(TRANSACTION_REPOSITORY) private readonly repo: TransactionRepositoryPort,
    @Inject(CREDIT_STATEMENT_LOOKUP) private readonly statements: CreditStatementLookupPort,
    @Inject(CUSTOM_FIELD_REPOSITORY) private readonly fields: CustomFieldRepositoryPort,
    @Inject(TRANSACTION_FIELD_VALUE_REPOSITORY)
    private readonly fieldValues: TransactionFieldValueRepositoryPort,
    @Inject(CARD_ACCOUNT_REPOSITORY) private readonly cards: CardAccountRepositoryPort,
    @Inject(CASH_BALANCE_LOOKUP) private readonly balances: CashBalanceLookupPort,
    @Inject(LATER_CASH_LOOKUP) private readonly laterCash: LaterCashLookupPort,
    config: ConfigService,
  ) {
    super();
    this.cursorSecret = getCursorSigningSecret(config);
  }

  protected async loadContext(query: ListTransactionsQuery): Promise<TransactionListFilter> {
    const deps = { fields: this.fields, values: this.fieldValues, cards: this.cards };
    return resolveListFilter(deps, query.userId, query.filters);
  }

  protected async handle(
    query: ListTransactionsQuery,
    where: TransactionListFilter,
  ): Promise<transactions.TransactionPage> {
    const { limit, cursor } = query.filters;
    const page = await this.repo.list(query.userId, where, {
      // Never unbounded (security run-3): without `limit`, a large page and a cursor.
      limit: limit ?? transactions.TRANSACTION_UNPAGED_MAX,
      cursor: cursor ? decodeCursor(cursor, this.cursorSecret) : undefined,
    });
    const items = page.items.map((r) => r.toContract());
    // One batched lookup per page (never per row) — almost always an empty
    // result, since only a statement's own payment movement ever matches.
    const paymentInfo = await this.statements.paymentInfoFor(items.map((i) => i.id));
    const transferInfo = await this.statements.transferInfoFor(items.map((i) => i.id));
    const automatic = await this.statements.autoPaymentIds(items.map((i) => i.id));
    const values = await this.fieldValues.listForTransactions(
      query.userId,
      items.map((i) => i.id),
    );
    const after = await balancesAfter(
      { balances: this.balances, cards: this.cards, laterCash: this.laterCash },
      query.userId,
      items,
    );
    return {
      items: items.map((raw) => {
        const i = {
          ...raw,
          customFields: values.get(raw.id) ?? {},
          balanceAfter: after.get(raw.id) ?? null,
          automaticPayment: automatic.has(raw.id),
        };
        const info = paymentInfo.get(i.id);
        const withPayment = info
          ? { ...i, paidStatementId: info.statementId, paidStatementAccountId: info.accountId }
          : i;
        const transferred = transferInfo.get(i.id);
        return transferred ? { ...withPayment, transferStatementId: transferred } : withPayment;
      }),
      nextCursor: page.nextCursor ? encodeCursor(page.nextCursor, this.cursorSecret) : null,
    };
  }
}
