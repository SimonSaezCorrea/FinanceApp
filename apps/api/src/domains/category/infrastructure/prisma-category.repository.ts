import { Inject, Injectable } from "@nestjs/common";
import { Prisma, type Category as CategoryRow } from "@prisma/client";

import type { reference } from "@finance/contracts";

import { PrismaService } from "../../../infra/prisma/prisma.service";
import {
  CATEGORY_PREFERENCE,
  type CategoryPreferencePort,
} from "../../category-preference/domain/ports/category-preference.port";
import type { PlannedCategory } from "../domain/custom-category.aggregate";
import type { CategoryLookupPort, CategoryRef } from "../domain/ports/category-lookup.port";
import type {
  CategoryRepositoryPort,
  CreateOwnResult,
  UpdateOwnResult,
} from "../domain/ports/category.repository.port";

function toContract(r: CategoryRow): reference.Category {
  const own = r.userId !== null;
  return {
    id: r.id,
    code: r.code,
    kind: r.kind,
    isSystem: r.isSystem,
    sortOrder: r.sortOrder,
    ...(own ? { name: r.name, icon: r.icon, isCustom: true } : {}),
  };
}

/** What a person may see: the global catalogue (no owner) plus their own. The
 * ONE place that decides it — every read below goes through it (Principle II). */
const visibleTo = (userId: string) => ({ OR: [{ userId: null }, { userId }] });

const isUniqueViolation = (e: unknown) =>
  e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002";

/** Adapter (FR-011) — the only file allowed to query the `category` table. Serves
 * the catalogue and the person's own categories, and the narrow lookup other
 * domains compose. */
@Injectable()
export class PrismaCategoryRepository implements CategoryRepositoryPort, CategoryLookupPort {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(CATEGORY_PREFERENCE) private readonly preferences: CategoryPreferencePort,
  ) {}

  async findAll(userId: string): Promise<reference.Category[]> {
    const [rows, prefs] = await Promise.all([
      this.prisma.category.findMany({
        where: visibleTo(userId),
        orderBy: [{ sortOrder: "asc" }, { code: "asc" }, { name: "asc" }],
      }),
      this.preferences.listForUser(userId),
    ]);
    const byCategory = new Map(prefs.map((p) => [p.categoryId, p]));
    return rows.map((r) => {
      const dto = toContract(r);
      const pref = byCategory.get(r.id);
      if (!pref) return dto;
      // A person's own category carries its type on the row; only the catalogue's is overridden.
      const catalogue = r.userId === null;
      return {
        ...dto,
        kind: catalogue ? (pref.kind ?? dto.kind) : dto.kind,
        ...(catalogue && pref.kind && pref.kind !== dto.kind ? { kindOverridden: true } : {}),
        ...(pref.hidden ? { hidden: true } : {}),
      };
    });
  }

  async findById(userId: string, id: string): Promise<CategoryRef | null> {
    const row = await this.prisma.category.findFirst({
      where: { id, ...visibleTo(userId) },
      select: { id: true, code: true, kind: true, isSystem: true, userId: true },
    });
    if (!row) return null;
    const pref = row.userId === null ? await this.preferences.findOne(userId, id) : null;
    return {
      id: row.id,
      code: row.code,
      kind: pref?.kind ?? row.kind,
      isSystem: row.isSystem,
    };
  }

  async findCatalogue(id: string): Promise<reference.Category | null> {
    const row = await this.prisma.category.findFirst({ where: { id, userId: null } });
    return row ? toContract(row) : null;
  }

  async idForSystemCode(code: reference.SystemCategoryCode): Promise<string> {
    const row = await this.prisma.category.findUnique({ where: { code }, select: { id: true } });
    if (!row) throw new Error(`System category "${code}" is not seeded`);
    return row.id;
  }

  async findOwn(userId: string, id: string): Promise<reference.Category | null> {
    const row = await this.prisma.category.findFirst({ where: { id, userId } });
    return row ? toContract(row) : null;
  }

  async createOwn(plan: PlannedCategory, limit: number): Promise<CreateOwnResult> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        // One creation at a time per person: the count below and the insert are one step.
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`category:${plan.userId}`}))`;
        const count = await tx.category.count({ where: { userId: plan.userId } });
        if (count >= limit) return { status: "LIMIT" } as const;
        const row = await tx.category.create({
          data: {
            userId: plan.userId,
            name: plan.name,
            nameKey: plan.nameKey,
            icon: plan.icon,
            kind: plan.kind,
            isSystem: false,
          },
        });
        return { status: "OK", category: toContract(row) } as const;
      });
    } catch (e) {
      if (isUniqueViolation(e)) return { status: "TAKEN" };
      throw e;
    }
  }

  async updateOwn(
    userId: string,
    id: string,
    patch: { name?: string; nameKey?: string; icon?: string; kind?: reference.CategoryKind },
  ): Promise<UpdateOwnResult> {
    try {
      const { count } = await this.prisma.category.updateMany({
        where: { id, userId },
        data: patch,
      });
      if (count === 0) return { status: "NOT_FOUND" };
      const row = await this.prisma.category.findFirst({ where: { id, userId } });
      return row ? { status: "OK", category: toContract(row) } : { status: "NOT_FOUND" };
    } catch (e) {
      if (isUniqueViolation(e)) return { status: "TAKEN" };
      throw e;
    }
  }

  async lockOwnWithTx(tx: unknown, userId: string, id: string): Promise<reference.Category | null> {
    const client = tx as PrismaService;
    const locked = await client.$queryRaw<{ id: string }[]>`
      SELECT "id" FROM "category" WHERE "id" = ${id} AND "userId" = ${userId} FOR UPDATE`;
    if (locked.length === 0) return null;
    const row = await client.category.findFirst({ where: { id, userId } });
    return row ? toContract(row) : null;
  }

  async deleteOwnWithTx(tx: unknown, userId: string, id: string): Promise<void> {
    const client = tx as PrismaService;
    await client.category.deleteMany({ where: { id, userId } });
  }
}
