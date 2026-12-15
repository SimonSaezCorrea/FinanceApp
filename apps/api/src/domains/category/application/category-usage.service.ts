import { Inject, Injectable } from "@nestjs/common";

import { TRANSACTION_CATEGORY_USAGE } from "../../transaction/domain/ports/category-usage.port";
import { INSTALLMENT_PLAN_CATEGORY_USAGE } from "../../installment-plan/domain/ports/category-usage.port";
import { RECURRING_EXPENSE_CATEGORY_USAGE } from "../../recurring-expense/domain/ports/category-usage.port";
import { MOVEMENT_TEMPLATE_CATEGORY_USAGE } from "../../movement-template/domain/ports/category-usage.port";
import type { CategoryUsagePort } from "../../transaction/domain/ports/category-usage.port";

export interface CategoryUsage {
  transactions: number;
  installmentPlans: number;
  recurring: number;
  templates: number;
  expense: number;
  income: number;
}

/**
 * Reads and reassigns what uses a category across the four tables that store a
 * `categoryId` — each through its own domain's port, never a cross-table query
 * (Constitution VI).
 */
@Injectable()
export class CategoryUsageService {
  constructor(
    @Inject(TRANSACTION_CATEGORY_USAGE) private readonly transactions: CategoryUsagePort,
    @Inject(INSTALLMENT_PLAN_CATEGORY_USAGE) private readonly plans: CategoryUsagePort,
    @Inject(RECURRING_EXPENSE_CATEGORY_USAGE) private readonly recurring: CategoryUsagePort,
    @Inject(MOVEMENT_TEMPLATE_CATEGORY_USAGE) private readonly templates: CategoryUsagePort,
  ) {}

  async usageOf(userId: string, categoryId: string): Promise<CategoryUsage> {
    const [t, p, r, m] = await Promise.all([
      this.transactions.usage(userId, categoryId),
      this.plans.usage(userId, categoryId),
      this.recurring.usage(userId, categoryId),
      this.templates.usage(userId, categoryId),
    ]);
    return {
      transactions: t.expense + t.income,
      installmentPlans: p.expense + p.income,
      recurring: r.expense + r.income,
      templates: m.expense + m.income,
      expense: t.expense + p.expense + r.expense + m.expense,
      income: t.income + p.income + r.income + m.income,
    };
  }

  /** Rows per category, summed over the four tables. */
  async countsByCategory(userId: string): Promise<Record<string, number>> {
    const maps = await Promise.all([
      this.transactions.countsByCategory(userId),
      this.plans.countsByCategory(userId),
      this.recurring.countsByCategory(userId),
      this.templates.countsByCategory(userId),
    ]);
    const out: Record<string, number> = {};
    for (const map of maps) for (const [id, n] of Object.entries(map)) out[id] = (out[id] ?? 0) + n;
    return out;
  }

  async reassignWithTx(
    tx: unknown,
    userId: string,
    from: string,
    to: string | null,
  ): Promise<void> {
    await this.transactions.reassignWithTx(tx, userId, from, to);
    await this.plans.reassignWithTx(tx, userId, from, to);
    await this.recurring.reassignWithTx(tx, userId, from, to);
    await this.templates.reassignWithTx(tx, userId, from, to);
  }
}
