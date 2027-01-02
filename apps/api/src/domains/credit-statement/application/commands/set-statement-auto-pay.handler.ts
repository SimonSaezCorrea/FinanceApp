import { Inject, Injectable } from "@nestjs/common";
import { CommandHandler, EventBus } from "@nestjs/cqrs";

import { BaseCommandHandler, type HandleResult } from "../../../../infra/cqrs/base-command.handler";
import { PrismaService } from "../../../../infra/prisma/prisma.service";
import { StatementNotFoundError } from "../../domain/errors";
import {
  CREDIT_STATEMENT_REPOSITORY,
  type CreditStatementRepositoryPort,
} from "../../domain/ports/credit-statement.repository.port";
import { SetStatementAutoPayCommand } from "./set-statement-auto-pay.command";

/** Retry-safe (form (a)): an absolute state, on the statement locked so it can't cross with the
 * payment being recorded at that moment. */
@Injectable()
@CommandHandler(SetStatementAutoPayCommand)
export class SetStatementAutoPayHandler extends BaseCommandHandler<
  SetStatementAutoPayCommand,
  void,
  null
> {
  constructor(
    eventBus: EventBus,
    @Inject(CREDIT_STATEMENT_REPOSITORY) private readonly statements: CreditStatementRepositoryPort,
    private readonly prisma: PrismaService,
  ) {
    super(eventBus);
  }

  protected async loadContext(): Promise<null> {
    return null;
  }

  protected async handle(command: SetStatementAutoPayCommand): Promise<HandleResult<void>> {
    await this.prisma.$transaction(async (tx) => {
      const statement = await this.statements.findByIdForUpdateWithTx(
        tx,
        command.userId,
        command.accountId,
        command.statementId,
      );
      if (!statement) throw new StatementNotFoundError();
      statement.setAutomatic(command.automatic);
      await this.statements.saveWithTx(tx, statement);
    });
    return { result: undefined, events: [] };
  }
}
