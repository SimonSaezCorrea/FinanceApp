import { Inject, Injectable } from "@nestjs/common";
import { CommandHandler, EventBus } from "@nestjs/cqrs";

import type { transactions } from "@finance/contracts";

import {
  CATEGORY_LOOKUP,
  type CategoryLookupPort,
} from "../../../category/domain/ports/category-lookup.port";
import { assertSelectableCategory } from "../../../category/domain/category-policy";
import type { HandleResult } from "../../../../infra/cqrs/base-command.handler";
import {
  BaseIdempotentCommandHandler,
  type CompleteFn,
} from "../../../../infra/cqrs/base-idempotent-command.handler";
import { generateRowId } from "../../../../infra/id/generate-row-id";
import {
  IDEMPOTENCY_RECORD_REPOSITORY,
  type IdempotencyRecordRepositoryPort,
} from "../../../idempotency-record/domain/ports/idempotency-record.repository.port";
import { PrismaService } from "../../../../infra/prisma/prisma.service";
import {
  BANK_ACCOUNT_REPOSITORY,
  type BankAccountRepositoryPort,
} from "../../../bank-account/domain/ports/bank-account.repository.port";
import {
  CREDIT_STATEMENT_REPOSITORY,
  type CreditStatementRepositoryPort,
} from "../../../credit-statement/domain/ports/credit-statement.repository.port";
import {
  CUSTOM_FIELD_REPOSITORY,
  type CustomFieldRepositoryPort,
} from "../../../custom-field/domain/ports/custom-field.repository.port";
import {
  TRANSACTION_FIELD_VALUE_REPOSITORY,
  type TransactionFieldValueRepositoryPort,
} from "../../../transaction-field-value/domain/ports/transaction-field-value.repository.port";
import { resolveCreationValues, valuesRecord } from "../custom-field-values";
import { writeTransferPairWithTx } from "../transfer-legs";
import { TransferPolicy, type TransferAccountContext } from "../../domain/transfer-policy";
import {
  TRANSACTION_REPOSITORY,
  type TransactionRepositoryPort,
} from "../../domain/ports/transaction.repository.port";
import { CreateTransferCommand } from "./create-transfer.command";

interface Context {
  from: TransferAccountContext | null;
  to: TransferAccountContext | null;
}

/**
 * Creates a transfer: two ordinary rows sharing a `transferGroupId`, an EXPENSE
 * on the source and an INCOME on the destination, written with both balance
 * moves in one atomic step.
 *
 * Neither leg carries a `cardId` (FR-019). A transfer INTO a credit card account
 * is paying the card: that leg lowers the pool instead of adding cash and joins
 * the account's open period — and like every transfer it is left out of income
 * and spending (`EXCLUDE_TRANSFERS`), because moving money between your own
 * accounts is neither.
 */
@Injectable()
@CommandHandler(CreateTransferCommand)
export class CreateTransferHandler extends BaseIdempotentCommandHandler<
  CreateTransferCommand,
  transactions.Transfer,
  Context
> {
  protected readonly operation = "transaction.createTransfer";
  protected override readonly successStatus = 201;

  constructor(
    eventBus: EventBus,
    @Inject(IDEMPOTENCY_RECORD_REPOSITORY) records: IdempotencyRecordRepositoryPort,
    @Inject(TRANSACTION_REPOSITORY) private readonly repo: TransactionRepositoryPort,
    @Inject(BANK_ACCOUNT_REPOSITORY) private readonly accounts: BankAccountRepositoryPort,
    private readonly prisma: PrismaService,
    @Inject(CATEGORY_LOOKUP) private readonly categories: CategoryLookupPort,
    @Inject(CREDIT_STATEMENT_REPOSITORY)
    private readonly statements: CreditStatementRepositoryPort,
    @Inject(CUSTOM_FIELD_REPOSITORY) private readonly customFieldsRepo: CustomFieldRepositoryPort,
    @Inject(TRANSACTION_FIELD_VALUE_REPOSITORY)
    private readonly fieldValuesRepo: TransactionFieldValueRepositoryPort,
  ) {
    super(eventBus, records);
  }

  protected requestBody(command: CreateTransferCommand): unknown {
    return command.input;
  }

  protected async loadContext(command: CreateTransferCommand): Promise<Context> {
    await assertSelectableCategory(this.categories, command.userId, command.input.categoryId);
    return loadTransferAccounts(
      this.accounts,
      command.userId,
      command.input.fromBankAccountId,
      command.input.toBankAccountId,
    );
  }

  protected async handleIdempotent(
    command: CreateTransferCommand,
    context: Context,
    complete: CompleteFn<transactions.Transfer>,
  ): Promise<HandleResult<transactions.Transfer>> {
    const { input, userId } = command;
    TransferPolicy.validate(input, context.from, context.to);

    const transferGroupId = generateRowId();
    const fields = await this.customFieldsRepo.listForUser(userId);
    const leg = (accountId: string) => ({
      kind: "TRANSFER" as const,
      bankAccountId: accountId,
      cardKind: null,
    });
    const outgoingValues = resolveCreationValues(
      fields,
      leg(input.fromBankAccountId),
      input.outgoingCustomFields,
      "outgoingCustomFields",
    );
    const incomingValues = resolveCreationValues(
      fields,
      leg(input.toBankAccountId),
      input.incomingCustomFields,
      "incomingCustomFields",
    );

    const result = await this.prisma.$transaction(async (tx) => {
      const pair = await writeTransferPairWithTx(
        { repo: this.repo, statements: this.statements, accounts: this.accounts },
        tx,
        userId,
        transferGroupId,
        { ...input, occurredAt: new Date(input.occurredAt) },
        context.from!,
        context.to!,
      );
      await this.fieldValuesRepo.upsertManyWithTx(tx, userId, [
        ...outgoingValues.map((v) => ({ ...v, transactionId: pair.outgoing.id })),
        ...incomingValues.map((v) => ({ ...v, transactionId: pair.incoming.id })),
      ]);
      const base = toTransferContract(pair);
      const contract = {
        ...base,
        outgoing: { ...base.outgoing, customFields: valuesRecord(outgoingValues) },
        incoming: { ...base.incoming, customFields: valuesRecord(incomingValues) },
      };
      await complete(tx, contract);
      return contract;
    });

    return { result, events: [] };
  }
}

/** Shared by the create/update handlers — each account read through its own port. */
export async function loadTransferAccounts(
  accounts: BankAccountRepositoryPort,
  userId: string,
  fromId: string | undefined,
  toId: string | undefined,
): Promise<{ from: TransferAccountContext | null; to: TransferAccountContext | null }> {
  const load = async (id: string | undefined) => {
    if (!id) return null;
    const account = await accounts.findById(userId, id);
    if (!account) return null;
    const snap = account.snapshot();
    // `currentBalance` is what bounds a PREPAID source's outgoing leg.
    return {
      id: snap.id,
      type: snap.type,
      currentBalance: account.currentBalance,
      currency: snap.currency,
      createdAt: snap.createdAt,
    };
  };
  return { from: await load(fromId), to: await load(toId) };
}

export function toTransferContract(pair: {
  transferGroupId: string;
  outgoing: { toContract: () => transactions.Transaction };
  incoming: { toContract: () => transactions.Transaction };
}): transactions.Transfer {
  return {
    transferGroupId: pair.transferGroupId,
    outgoing: pair.outgoing.toContract(),
    incoming: pair.incoming.toContract(),
  };
}
