import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  UseGuards,
} from "@nestjs/common";
import { CommandBus, QueryBus } from "@nestjs/cqrs";
import { z } from "zod";

import { reference, rowId } from "@finance/contracts";

import { CurrentUser, type AuthUser } from "../../../infra/auth/current-user.decorator";
import { JwtAuthGuard } from "../../../infra/auth/jwt-auth.guard";
import { ZodParamsPipe } from "../../../infra/http/zod-params.pipe";
import { ZodValidationPipe } from "../../../infra/http/zod-validation.pipe";
import {
  CreateCategoryCommand,
  RemoveCategoryCommand,
  UpdateCategoryCommand,
  UpdateCategoryPreferenceCommand,
} from "../application/commands/category.commands";
import {
  GetCategoryDeletionImpactQuery,
  ListCategoriesQuery,
} from "../application/queries/list-categories.query";

const idParams = z.object({ id: rowId });

/** Facade (FR-012) for `/categories`: the catalogue plus the caller's own, and CRUD of
 * the caller's own (specs/044). Authed; every operation is scoped to the caller. */
@Controller("categories")
@UseGuards(JwtAuthGuard)
export class CategoriesController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
  ) {}

  @Get()
  list(@CurrentUser() user: AuthUser): Promise<reference.Category[]> {
    return this.queryBus.execute(new ListCategoriesQuery(user.id));
  }

  @Post()
  create(
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(reference.createCategorySchema)) body: reference.CreateCategory,
  ): Promise<reference.Category> {
    return this.commandBus.execute(new CreateCategoryCommand(user.id, body));
  }

  @Get(":id/deletion-impact")
  impact(
    @CurrentUser() user: AuthUser,
    @Param(new ZodParamsPipe(idParams)) params: { id: string },
  ): Promise<reference.CategoryDeletionImpact> {
    return this.queryBus.execute(new GetCategoryDeletionImpactQuery(user.id, params.id));
  }

  @Patch(":id")
  update(
    @CurrentUser() user: AuthUser,
    @Param(new ZodParamsPipe(idParams)) params: { id: string },
    @Body(new ZodValidationPipe(reference.updateCategorySchema)) body: reference.UpdateCategory,
  ): Promise<reference.Category> {
    return this.commandBus.execute(new UpdateCategoryCommand(user.id, params.id, body));
  }

  @Patch(":id/preference")
  preference(
    @CurrentUser() user: AuthUser,
    @Param(new ZodParamsPipe(idParams)) params: { id: string },
    @Body(new ZodValidationPipe(reference.updateCategoryPreferenceSchema))
    body: reference.UpdateCategoryPreference,
  ): Promise<reference.Category> {
    return this.commandBus.execute(new UpdateCategoryPreferenceCommand(user.id, params.id, body));
  }

  @Delete(":id")
  @HttpCode(204)
  async remove(
    @CurrentUser() user: AuthUser,
    @Param(new ZodParamsPipe(idParams)) params: { id: string },
    @Body(new ZodValidationPipe(reference.removeCategorySchema)) body: reference.RemoveCategory,
  ): Promise<void> {
    await this.commandBus.execute(new RemoveCategoryCommand(user.id, params.id, body));
  }
}
