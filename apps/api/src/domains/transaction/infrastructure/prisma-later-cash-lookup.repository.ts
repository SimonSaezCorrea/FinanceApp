import { Injectable } from "@nestjs/common";

import { PrismaService } from "../../../infra/prisma/prisma.service";
import type { LaterCashLookupPort } from "../domain/ports/later-cash-lookup.port";

/** Adapter for the running-balance slice of the `transaction` table: one window per account. */
@Injectable()
export class PrismaLaterCashLookupRepository implements LaterCashLookupPort {
  constructor(private readonly prisma: PrismaService) {}

  async cashMovedAfter(
    userId: string,
    input: Parameters<LaterCashLookupPort["cashMovedAfter"]>[1],
  ): Promise<Map<string, string>> {
    if (input.transactionIds.length === 0 || input.accountIds.length === 0) return new Map();
    const rows = await this.prisma.$queryRaw<{ id: string; later: string }[]>`
      SELECT "id", "later"::text AS "later"
      FROM (
        SELECT "id",
               COALESCE(
                 SUM(
                   CASE
                     WHEN "cardId" = ANY(${[...input.creditCardIds]}::text[]) THEN 0
                     WHEN "type" = 'INCOME' THEN "amount"
                     ELSE -"amount"
                   END
                 ) OVER (
                   PARTITION BY "bankAccountId"
                   ORDER BY "occurredAt" DESC, "id" DESC
                   ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING
                 ),
                 0
               ) AS "later"
        FROM "transaction"
        WHERE "userId" = ${userId}
          AND "bankAccountId" = ANY(${[...input.accountIds]}::text[])
          AND "occurredAt" >= ${input.since}
      ) AS movements
      WHERE "id" = ANY(${[...input.transactionIds]}::text[])
    `;
    return new Map(rows.map((r) => [r.id, r.later]));
  }
}
