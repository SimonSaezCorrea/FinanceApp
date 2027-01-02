import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  Param,
  Patch,
  Post,
  Put,
  UseGuards,
} from "@nestjs/common";
import { CommandBus, QueryBus } from "@nestjs/cqrs";

import { accounts, idempotency } from "@finance/contracts";

import { CurrentUser, type AuthUser } from "../../../infra/auth/current-user.decorator";
import { JwtAuthGuard } from "../../../infra/auth/jwt-auth.guard";
import { requireIdempotencyKey } from "../../../infra/http/idempotency-key";
import { ZodParamsPipe } from "../../../infra/http/zod-params.pipe";
import { ZodValidationPipe } from "../../../infra/http/zod-validation.pipe";
import { accountIdParamsSchema } from "../../bank-account/presentation/dto/account-id.params";
import { GenerateStatementsCommand } from "../application/commands/generate-statements.command";
import { PayCreditStatementCommand } from "../application/commands/pay-credit-statement.command";
import { PrepayOpenPeriodCommand } from "../application/commands/prepay-open-period.command";
import { SetAutoPayCommand } from "../application/commands/set-auto-pay.command";
import { SetStatementAutoPayCommand } from "../application/commands/set-statement-auto-pay.command";
import { SyncStatementCommand } from "../application/commands/sync-statement.command";
import { TransferStatementCommand } from "../application/commands/transfer-statement.command";
import { UndoStatementPaymentCommand } from "../application/commands/undo-statement-payment.command";
import { UndoTransferStatementCommand } from "../application/commands/undo-transfer-statement.command";
import { UpdateStatementDatesCommand } from "../application/commands/update-statement-dates.command";
import { UpdateStatementPaymentCommand } from "../application/commands/update-statement-payment.command";
import { ListCreditStatementsQuery } from "../application/queries/list-credit-statements.query";
import { statementParamsSchema } from "./dto/statement.params";

/**
 * Facade (FR-012) for the `credit-statement` table. Nested under `/accounts` so
 * the public URLs are byte-identical to before the one-table-one-domain split
 * (no contract change) — the routes simply moved to the domain that owns the
 * table they act on.
 */
@Controller("accounts")
@UseGuards(JwtAuthGuard)
export class CreditStatementsController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
  ) {}

  @Post(":id/generate-statements")
  async generateStatements(
    @CurrentUser() user: AuthUser,
    @Param(new ZodParamsPipe(accountIdParamsSchema)) params: { id: string },
    @Body(new ZodValidationPipe(accounts.generateStatementSchema))
    body: accounts.GenerateStatement,
  ): Promise<accounts.CreditStatement[]> {
    await this.commandBus.execute(
      new GenerateStatementsCommand(
        user.id,
        params.id,
        new Date(body.periodStart),
        new Date(body.closedAt),
        new Date(body.dueDate),
      ),
    );
    return this.queryBus.execute(new ListCreditStatementsQuery(user.id, params.id));
  }

  /** Spec 045: the card pays its statements itself on their due date, from this account (or stops).
   * Answers the list: every unpaid one now says whether it will. */
  @Put(":id/autopay")
  async setAutoPay(
    @CurrentUser() user: AuthUser,
    @Param(new ZodParamsPipe(accountIdParamsSchema)) params: { id: string },
    @Body(new ZodValidationPipe(accounts.setAutoPaySchema)) body: accounts.SetAutoPay,
  ): Promise<accounts.CreditStatement[]> {
    await this.commandBus.execute(
      new SetAutoPayCommand(user.id, params.id, body.enabled ? body.fromAccountId : null),
    );
    return this.queryBus.execute(new ListCreditStatementsQuery(user.id, params.id));
  }

  @Put(":id/credit-statements/:statementId/autopay")
  async setStatementAutoPay(
    @CurrentUser() user: AuthUser,
    @Param(new ZodParamsPipe(statementParamsSchema)) params: { id: string; statementId: string },
    @Body(new ZodValidationPipe(accounts.setStatementAutoPaySchema))
    body: accounts.SetStatementAutoPay,
  ): Promise<accounts.CreditStatement[]> {
    await this.commandBus.execute(
      new SetStatementAutoPayCommand(user.id, params.id, params.statementId, body.automatic),
    );
    return this.queryBus.execute(new ListCreditStatementsQuery(user.id, params.id));
  }

  @Get(":id/credit-statements")
  listCreditStatements(
    @CurrentUser() user: AuthUser,
    @Param(new ZodParamsPipe(accountIdParamsSchema)) params: { id: string },
  ): Promise<accounts.CreditStatement[]> {
    return this.queryBus.execute(new ListCreditStatementsQuery(user.id, params.id));
  }

  @Post(":id/credit-statements/:statementId/pay")
  payCreditStatement(
    @CurrentUser() user: AuthUser,
    @Param(new ZodParamsPipe(statementParamsSchema)) params: { id: string; statementId: string },
    @Body(new ZodValidationPipe(accounts.payCreditStatementSchema))
    body: accounts.PayCreditStatement,
    @Headers(idempotency.IDEMPOTENCY_HEADER) rawIdempotencyKey: unknown,
  ): Promise<accounts.CreditStatement> {
    const idempotencyKey = requireIdempotencyKey(rawIdempotencyKey);
    return this.commandBus.execute(
      new PayCreditStatementCommand(
        user.id,
        params.id,
        params.statementId,
        body.fromAccountId,
        idempotencyKey,
        body.amount,
        body.paidAt ? new Date(body.paidAt) : undefined,
        body.reference,
        body.chargedAmount,
      ),
    );
  }

  /** Spec 019: abona against the CURRENTLY OPEN period without closing it —
   * distinct from `pay`, which always settles (and closes, if not already). */
  @Post(":id/credit-statements/:statementId/prepay")
  prepayOpenPeriod(
    @CurrentUser() user: AuthUser,
    @Param(new ZodParamsPipe(statementParamsSchema)) params: { id: string; statementId: string },
    @Body(new ZodValidationPipe(accounts.prepayCreditStatementSchema))
    body: accounts.PrepayCreditStatement,
    @Headers(idempotency.IDEMPOTENCY_HEADER) rawIdempotencyKey: unknown,
  ): Promise<accounts.CreditStatement> {
    const idempotencyKey = requireIdempotencyKey(rawIdempotencyKey);
    return this.commandBus.execute(
      new PrepayOpenPeriodCommand(
        user.id,
        params.id,
        params.statementId,
        body.fromAccountId,
        body.amount,
        idempotencyKey,
        body.paidAt ? new Date(body.paidAt) : undefined,
        body.reference,
        body.chargedAmount,
        body.target,
      ),
    );
  }

  /** Spec 028 US3: the bank converted an overdue period in another currency into a charge on
   * the account's own currency. `amount` is that charge, in the account's currency. */
  @Post(":id/credit-statements/:statementId/transfer")
  transferStatement(
    @CurrentUser() user: AuthUser,
    @Param(new ZodParamsPipe(statementParamsSchema)) params: { id: string; statementId: string },
    @Body(new ZodValidationPipe(accounts.transferStatementSchema))
    body: accounts.TransferStatement,
    @Headers(idempotency.IDEMPOTENCY_HEADER) rawIdempotencyKey: unknown,
  ): Promise<accounts.CreditStatement> {
    const idempotencyKey = requireIdempotencyKey(rawIdempotencyKey);
    return this.commandBus.execute(
      new TransferStatementCommand(
        user.id,
        params.id,
        params.statementId,
        body.amount,
        idempotencyKey,
        body.transferredAt ? new Date(body.transferredAt) : undefined,
      ),
    );
  }

  /** "Deshacer pago": undoes a statement's payment (back to PENDING) while the period that
   * received its shortfall, if any, isn't settled. */
  @Delete(":id/credit-statements/:statementId/payment")
  undoStatementPayment(
    @CurrentUser() user: AuthUser,
    @Param(new ZodParamsPipe(statementParamsSchema)) params: { id: string; statementId: string },
    @Headers(idempotency.IDEMPOTENCY_HEADER) rawIdempotencyKey: unknown,
  ): Promise<accounts.CreditStatement> {
    const idempotencyKey = requireIdempotencyKey(rawIdempotencyKey);
    return this.commandBus.execute(
      new UndoStatementPaymentCommand(user.id, params.id, params.statementId, idempotencyKey),
    );
  }

  /** Undoes a transfer while the period that received the charge isn't settled. */
  @Delete(":id/credit-statements/:statementId/transfer")
  undoTransferStatement(
    @CurrentUser() user: AuthUser,
    @Param(new ZodParamsPipe(statementParamsSchema)) params: { id: string; statementId: string },
    @Headers(idempotency.IDEMPOTENCY_HEADER) rawIdempotencyKey: unknown,
  ): Promise<accounts.CreditStatement> {
    const idempotencyKey = requireIdempotencyKey(rawIdempotencyKey);
    return this.commandBus.execute(
      new UndoTransferStatementCommand(user.id, params.id, params.statementId, idempotencyKey),
    );
  }

  /** Correct a generated statement's dates (start, close, payment due). Answers the
   * whole list, like generating: moving a close also moves the next period. */
  @Patch(":id/credit-statements/:statementId/dates")
  async updateStatementDates(
    @CurrentUser() user: AuthUser,
    @Param(new ZodParamsPipe(statementParamsSchema)) params: { id: string; statementId: string },
    @Body(new ZodValidationPipe(accounts.updateStatementDatesSchema))
    body: accounts.UpdateStatementDates,
  ): Promise<accounts.CreditStatement[]> {
    await this.commandBus.execute(
      new UpdateStatementDatesCommand(
        user.id,
        params.id,
        params.statementId,
        new Date(body.periodStart),
        new Date(body.closedAt),
        new Date(body.dueDate),
      ),
    );
    return this.queryBus.execute(new ListCreditStatementsQuery(user.id, params.id));
  }

  /** Correct what was PAID on a settled period (not its amount — that is `sync`). */
  @Patch(":id/credit-statements/:statementId/payment")
  updateStatementPayment(
    @CurrentUser() user: AuthUser,
    @Param(new ZodParamsPipe(statementParamsSchema)) params: { id: string; statementId: string },
    @Body(new ZodValidationPipe(accounts.updateStatementPaymentSchema))
    body: accounts.UpdateStatementPayment,
  ): Promise<accounts.CreditStatement> {
    return this.commandBus.execute(
      new UpdateStatementPaymentCommand(
        user.id,
        params.id,
        params.statementId,
        body.amount,
        body.chargedAmount,
      ),
    );
  }

  /** Reconcile a period against the movements dated inside it (replaces the old
   *  manual amount correction). */
  @Post(":id/credit-statements/:statementId/sync")
  syncCreditStatement(
    @CurrentUser() user: AuthUser,
    @Param(new ZodParamsPipe(statementParamsSchema)) params: { id: string; statementId: string },
  ): Promise<accounts.CreditStatement> {
    return this.commandBus.execute(
      new SyncStatementCommand(user.id, params.id, params.statementId),
    );
  }
}
