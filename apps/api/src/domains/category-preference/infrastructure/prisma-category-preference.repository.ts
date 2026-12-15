import { Injectable } from "@nestjs/common";

import { PrismaService } from "../../../infra/prisma/prisma.service";
import type {
  CategoryPreferencePort,
  CategoryPreferenceRow,
} from "../domain/ports/category-preference.port";

/** The only file allowed to query the `category-preference` table. */
@Injectable()
export class PrismaCategoryPreferenceRepository implements CategoryPreferencePort {
  constructor(private readonly prisma: PrismaService) {}

  async listForUser(userId: string): Promise<CategoryPreferenceRow[]> {
    return this.prisma.categoryPreference.findMany({
      where: { userId },
      select: { categoryId: true, hidden: true, kind: true },
    });
  }

  async findOne(userId: string, categoryId: string): Promise<CategoryPreferenceRow | null> {
    return this.prisma.categoryPreference.findUnique({
      where: { userId_categoryId: { userId, categoryId } },
      select: { categoryId: true, hidden: true, kind: true },
    });
  }

  async upsert(
    userId: string,
    categoryId: string,
    patch: { hidden?: boolean; kind?: CategoryPreferenceRow["kind"] },
  ): Promise<void> {
    await this.prisma.categoryPreference.upsert({
      where: { userId_categoryId: { userId, categoryId } },
      create: { userId, categoryId, hidden: patch.hidden ?? false, kind: patch.kind ?? null },
      update: patch,
    });
  }
}
