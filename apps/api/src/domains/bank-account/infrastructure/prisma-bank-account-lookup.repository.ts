import { Injectable } from "@nestjs/common";

import { PrismaService } from "../../../infra/prisma/prisma.service";
import type { BankAccountLookupPort } from "../domain/ports/bank-account-lookup.port";
import type { CashBalanceLookupPort } from "../domain/ports/cash-balance-lookup.port";

/** Adapter for the narrow lookups over the `bank-account` table: ownership and cash balances. */
@Injectable()
export class PrismaBankAccountLookupRepository
  implements BankAccountLookupPort, CashBalanceLookupPort
{
  constructor(private readonly prisma: PrismaService) {}

  async accountOwned(userId: string, accountId: string): Promise<boolean> {
    const row = await this.prisma.bankAccount.findFirst({
      where: { id: accountId, userId },
      select: { id: true },
    });
    return row !== null;
  }

  async cashBalances(userId: string, accountIds: readonly string[]): Promise<Map<string, string>> {
    const rows = await this.prisma.bankAccount.findMany({
      where: { userId, id: { in: [...accountIds] }, type: { not: "CREDIT_CARD" } },
      select: { id: true, currentBalance: true },
    });
    return new Map(rows.map((r) => [r.id, r.currentBalance.toString()]));
  }
}
