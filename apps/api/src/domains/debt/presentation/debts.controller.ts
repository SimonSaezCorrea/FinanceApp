import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  Param,
  Patch,
  Post,
  UseGuards,
} from "@nestjs/common";
import { CommandBus, QueryBus } from "@nestjs/cqrs";

import { debts, idempotency } from "@finance/contracts";

import { CurrentUser, type AuthUser } from "../../../infra/auth/current-user.decorator";
import { JwtAuthGuard } from "../../../infra/auth/jwt-auth.guard";
import { requireIdempotencyKey } from "../../../infra/http/idempotency-key";
import { generateRowId } from "../../../infra/id/generate-row-id";
import { ZodParamsPipe } from "../../../infra/http/zod-params.pipe";
import { ZodValidationPipe } from "../../../infra/http/zod-validation.pipe";
import { CreateDebtCommand } from "../application/commands/create-debt.command";
import { RegisterDebtPaymentCommand } from "../application/commands/register-debt-payment.command";
import { RemoveDebtCommand } from "../application/commands/remove-debt.command";
import { SettleDebtCommand } from "../application/commands/settle-debt.command";
import { UndoDebtPaymentCommand } from "../application/commands/undo-debt-payment.command";
import { UnsettleDebtCommand } from "../application/commands/unsettle-debt.command";
import { UpdateDebtCommand } from "../application/commands/update-debt.command";
import { WriteOffDebtCommand } from "../application/commands/write-off-debt.command";
import { GetDebtQuery } from "../application/queries/get-debt.query";
import { ListDebtsQuery } from "../application/queries/list-debts.query";
import { debtIdParamsSchema } from "./dto/debt-id.params";

/**
 * Facade (FR-012): translates each HTTP request into a command/query and
 * dispatches it via `CommandBus`/`QueryBus` — never constructs an aggregate,
 * never calls a repository, never contains a business-rule `if`.
 */
@Controller("debts")
@UseGuards(JwtAuthGuard)
export class DebtsController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
  ) {}

  @Get()
  list(@CurrentUser() user: AuthUser): Promise<debts.Debt[]> {
    return this.queryBus.execute(new ListDebtsQuery(user.id));
  }

  @Get(":id")
  get(
    @CurrentUser() user: AuthUser,
    @Param(new ZodParamsPipe(debtIdParamsSchema)) params: { id: string },
  ): Promise<debts.Debt> {
    return this.queryBus.execute(new GetDebtQuery(user.id, params.id));
  }

  @Post()
  create(
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(debts.createDebtSchema)) body: debts.CreateDebt,
    @Headers(idempotency.IDEMPOTENCY_HEADER) rawIdempotencyKey: unknown,
  ): Promise<debts.Debt> {
    // Mandatory once money moves. A client from before `movementAccountId` sends no key (and can't
    // ask for the movement), so without one the attempt just gets its own.
    const idempotencyKey =
      body.movementAccountId || rawIdempotencyKey !== undefined
        ? requireIdempotencyKey(rawIdempotencyKey)
        : generateRowId();
    return this.commandBus.execute(new CreateDebtCommand(user.id, body, idempotencyKey));
  }

  @Patch(":id")
  update(
    @CurrentUser() user: AuthUser,
    @Param(new ZodParamsPipe(debtIdParamsSchema)) params: { id: string },
    @Body(new ZodValidationPipe(debts.updateDebtSchema)) body: debts.UpdateDebt,
  ): Promise<debts.Debt> {
    return this.commandBus.execute(new UpdateDebtCommand(user.id, params.id, body));
  }

  @Post(":id/settle")
  @HttpCode(204)
  async settle(
    @CurrentUser() user: AuthUser,
    @Param(new ZodParamsPipe(debtIdParamsSchema)) params: { id: string },
    @Body(new ZodValidationPipe(debts.payDebtSchema)) body: debts.PayDebt,
    @Headers(idempotency.IDEMPOTENCY_HEADER) rawIdempotencyKey: unknown,
  ): Promise<void> {
    const idempotencyKey = requireIdempotencyKey(rawIdempotencyKey);
    await this.commandBus.execute(new SettleDebtCommand(user.id, params.id, idempotencyKey, body));
  }

  @Post(":id/unsettle")
  @HttpCode(200)
  unsettle(
    @CurrentUser() user: AuthUser,
    @Param(new ZodParamsPipe(debtIdParamsSchema)) params: { id: string },
    @Headers(idempotency.IDEMPOTENCY_HEADER) rawIdempotencyKey: unknown,
  ): Promise<debts.Debt> {
    const idempotencyKey = requireIdempotencyKey(rawIdempotencyKey);
    return this.commandBus.execute(new UnsettleDebtCommand(user.id, params.id, idempotencyKey));
  }

  @Post(":id/register-payment")
  @HttpCode(200)
  registerPayment(
    @CurrentUser() user: AuthUser,
    @Param(new ZodParamsPipe(debtIdParamsSchema)) params: { id: string },
    @Body(new ZodValidationPipe(debts.payDebtSchema)) body: debts.PayDebt,
    @Headers(idempotency.IDEMPOTENCY_HEADER) rawIdempotencyKey: unknown,
  ): Promise<debts.Debt> {
    const idempotencyKey = requireIdempotencyKey(rawIdempotencyKey);
    return this.commandBus.execute(
      new RegisterDebtPaymentCommand(user.id, params.id, idempotencyKey, body),
    );
  }

  @Post(":id/undo-payment")
  @HttpCode(200)
  undoPayment(
    @CurrentUser() user: AuthUser,
    @Param(new ZodParamsPipe(debtIdParamsSchema)) params: { id: string },
    @Headers(idempotency.IDEMPOTENCY_HEADER) rawIdempotencyKey: unknown,
  ): Promise<debts.Debt> {
    const idempotencyKey = requireIdempotencyKey(rawIdempotencyKey);
    return this.commandBus.execute(new UndoDebtPaymentCommand(user.id, params.id, idempotencyKey));
  }

  /** Gives up on what is still pending ("no se pagará") — no money moves. */
  @Post(":id/write-off")
  @HttpCode(200)
  writeOff(
    @CurrentUser() user: AuthUser,
    @Param(new ZodParamsPipe(debtIdParamsSchema)) params: { id: string },
  ): Promise<debts.Debt> {
    return this.commandBus.execute(new WriteOffDebtCommand(user.id, params.id, true));
  }

  /** Undoes `write-off`: what was pending is owed again. */
  @Post(":id/reinstate")
  @HttpCode(200)
  reinstate(
    @CurrentUser() user: AuthUser,
    @Param(new ZodParamsPipe(debtIdParamsSchema)) params: { id: string },
  ): Promise<debts.Debt> {
    return this.commandBus.execute(new WriteOffDebtCommand(user.id, params.id, false));
  }

  @Delete(":id")
  @HttpCode(204)
  remove(
    @CurrentUser() user: AuthUser,
    @Param(new ZodParamsPipe(debtIdParamsSchema)) params: { id: string },
  ): Promise<void> {
    return this.commandBus.execute(new RemoveDebtCommand(user.id, params.id));
  }
}
