import { Injectable } from "@nestjs/common";

import { PrismaService } from "../../../infra/prisma/prisma.service";
import type { CategoryUsagePort } from "../domain/ports/category-usage.port";

/** Adapter for the category-usage slice of the `recurring-expense` table (specs/044). */
@Injectable()
export class PrismaRecurringExpenseCategoryUsageRepository implements CategoryUsagePort {
  constructor(private readonly prisma: PrismaService) {}

  async usage(userId: string, categoryId: string): Promise<{ expense: number; income: number }> {
    const expense = await this.prisma.recurringExpense.count({ where: { userId, categoryId } });
    return { expense, income: 0 };
  }

  async countsByCategory(userId: string): Promise<Record<string, number>> {
    const rows = await this.prisma.recurringExpense.groupBy({
      by: ["categoryId"],
      where: { userId, categoryId: { not: null } },
      _count: { _all: true },
    });
    const out: Record<string, number> = {};
    for (const r of rows) if (r.categoryId) out[r.categoryId] = r._count._all;
    return out;
  }

  async reassignWithTx(
    tx: unknown,
    userId: string,
    from: string,
    to: string | null,
  ): Promise<void> {
    const client = tx as PrismaService;
    await client.recurringExpense.updateMany({
      where: { userId, categoryId: from },
      data: { categoryId: to },
    });
  }
}
