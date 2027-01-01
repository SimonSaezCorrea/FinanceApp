import { Injectable } from "@nestjs/common";

import { PrismaService } from "../../../infra/prisma/prisma.service";
import type { RecurringPaymentLookupPort } from "../domain/ports/recurring-payment-lookup.port";

/** Adapter for the payments-of-a-series slice of the `transaction` table. */
@Injectable()
export class PrismaRecurringPaymentLookupRepository implements RecurringPaymentLookupPort {
  constructor(private readonly prisma: PrismaService) {}

  async existsForSeries(userId: string, seriesId: string, from: Date, to: Date): Promise<boolean> {
    const row = await this.prisma.transaction.findFirst({
      where: { userId, recurringExpenseId: seriesId, occurredAt: { gte: from, lt: to } },
      select: { id: true },
    });
    return row !== null;
  }
}
