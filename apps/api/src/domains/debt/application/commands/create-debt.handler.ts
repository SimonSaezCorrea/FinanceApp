import { Inject, Injectable } from "@nestjs/common";
import { CommandHandler, EventBus } from "@nestjs/cqrs";

import type { debts } from "@finance/contracts";
import { subtractMoney } from "@finance/money";

import type { HandleResult } from "../../../../infra/cqrs/base-command.handler";
import {
  BaseIdempotentCommandHandler,
  type CompleteFn,
} from "../../../../infra/cqrs/base-idempotent-command.handler";
import { generateRowId } from "../../../../infra/id/generate-row-id";
import { PrismaService } from "../../../../infra/prisma/prisma.service";
import { AccountNotFoundError } from "../../../bank-account/domain/errors";
import {
  BANK_ACCOUNT_REPOSITORY,
  type BankAccountRepositoryPort,
} from "../../../bank-account/domain/ports/bank-account.repository.port";
import {
  CATEGORY_LOOKUP,
  type CategoryLookupPort,
} from "../../../category/domain/ports/category-lookup.port";
import {
  IDEMPOTENCY_RECORD_REPOSITORY,
  type IdempotencyRecordRepositoryPort,
} from "../../../idempotency-record/domain/ports/idempotency-record.repository.port";
import { incrementBalanceCheckedWithTx } from "../../../transaction/application/account-limits";
import {
  TRANSACTION_WRITER_REPOSITORY,
  type TransactionWriterRepositoryPort,
} from "../../../transaction/domain/ports/transaction-writer.repository.port";
import { Debt, type PlannedDebt } from "../../domain/debt.aggregate";
import {
  DebtPaymentCurrencyMismatchError,
  DebtPaymentFromCreditAccountError,
} from "../../domain/errors";
import { DEBT_REPOSITORY, type DebtRepositoryPort } from "../../domain/ports/debt.repository.port";
import { CreateDebtCommand } from "./create-debt.command";

interface Context {
  plan: PlannedDebt;
  /** The account the loan's own movement goes on; null when none was asked for. */
  movementAccountId: string | null;
}

/**
 * Creates a debt and, with `movementAccountId`, the money changing hands that day: an EXPENSE when
 * it was lent (`OWED_TO_YOU`), an INCOME when it was received (`YOU_OWE`) — the opposite of its
 * payments. It is an ordinary movement linked to the debt: it touches none of the debt's payment
 * figures, so "deshacer abono" never reaches it.
 */
@Injectable()
@CommandHandler(CreateDebtCommand)
export class CreateDebtHandler extends BaseIdempotentCommandHandler<
  CreateDebtCommand,
  debts.Debt,
  Context
> {
  protected readonly operation = "debt.create";
  protected override readonly successStatus = 201;

  constructor(
    eventBus: EventBus,
    @Inject(IDEMPOTENCY_RECORD_REPOSITORY) records: IdempotencyRecordRepositoryPort,
    @Inject(DEBT_REPOSITORY) private readonly repo: DebtRepositoryPort,
    @Inject(BANK_ACCOUNT_REPOSITORY) private readonly accounts: BankAccountRepositoryPort,
    @Inject(TRANSACTION_WRITER_REPOSITORY)
    private readonly transactions: TransactionWriterRepositoryPort,
    private readonly prisma: PrismaService,
    @Inject(CATEGORY_LOOKUP) private readonly categories: CategoryLookupPort,
  ) {
    super(eventBus, records);
  }

  protected requestBody(command: CreateDebtCommand): unknown {
    return command.input;
  }

  protected async loadContext(command: CreateDebtCommand): Promise<Context> {
    const { input } = command;
    if (
      input.paymentAccountId &&
      !(await this.accounts.findById(command.userId, input.paymentAccountId))
    ) {
      throw new AccountNotFoundError();
    }
    if (input.movementAccountId) {
      const account = await this.accounts.findById(command.userId, input.movementAccountId);
      if (!account) throw new AccountNotFoundError();
      const { type, currency } = account.snapshot();
      if (type === "CREDIT_CARD") throw new DebtPaymentFromCreditAccountError();
      if (currency !== input.currency) throw new DebtPaymentCurrencyMismatchError();
    }
    const plan = Debt.planCreation({
      direction: input.direction,
      counterparty: input.counterparty,
      principal: input.principal,
      currency: input.currency,
      openedAt: new Date(input.openedAt),
      dueAt: input.dueAt ? new Date(input.dueAt) : undefined,
      interestApr: input.interestApr,
      title: input.title,
      notes: input.notes,
      totalInstallments: input.totalInstallments,
      installmentAmount: input.installmentAmount,
      frequency: input.frequency,
      frequencyInterval: input.frequencyInterval,
      paymentAccountId: input.paymentAccountId ?? null,
    });
    return { plan, movementAccountId: input.movementAccountId ?? null };
  }

  protected async handleIdempotent(
    command: CreateDebtCommand,
    { plan, movementAccountId }: Context,
    complete: CompleteFn<debts.Debt>,
  ): Promise<HandleResult<debts.Debt>> {
    const result = await this.prisma.$transaction(async (tx) => {
      const debt = await this.repo.createWithTx(tx, command.userId, plan);
      if (movementAccountId) {
        const lent = plan.direction === "OWED_TO_YOU";
        await this.transactions.createWithTx(tx, {
          id: generateRowId(),
          userId: command.userId,
          bankAccountId: movementAccountId,
          type: lent ? "EXPENSE" : "INCOME",
          amount: plan.principal,
          currency: plan.currency,
          occurredAt: plan.openedAt,
          categoryId: await this.categories.idForSystemCode("DEBTS"),
          description: plan.title ? `${plan.counterparty} · ${plan.title}` : plan.counterparty,
          debtId: debt.id,
        });
        await incrementBalanceCheckedWithTx(
          this.accounts,
          tx,
          command.userId,
          movementAccountId,
          lent ? subtractMoney("0", plan.principal) : plan.principal,
        );
      }
      const contract = debt.toContract();
      await complete(tx, contract);
      return contract;
    });
    return { result, events: [] };
  }
}
