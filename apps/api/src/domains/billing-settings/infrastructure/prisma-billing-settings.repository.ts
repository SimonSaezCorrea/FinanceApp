import { Injectable } from "@nestjs/common";

import { PrismaService } from "../../../infra/prisma/prisma.service";
import type { AutoPaySettings, BillingSettingsProps } from "../domain/billing-settings.entity";
import type { BillingSettingsRepositoryPort } from "../domain/ports/billing-settings.repository.port";

type Row = {
  billingCycleDay: number | null;
  cycleType: "BUSINESS_DAY" | "CALENDAR_DAY";
  paymentMethod: "MANUAL" | "AUTOMATIC";
  paymentDueDay: number | null;
  paymentDueCycleType: "BUSINESS_DAY" | "CALENDAR_DAY";
  minimumPaymentPercent: { toString(): string } | null;
};

const toProps = (row: Row): BillingSettingsProps => ({
  billingCycleDay: row.billingCycleDay,
  cycleType: row.cycleType,
  paymentMethod: row.paymentMethod,
  paymentDueDay: row.paymentDueDay,
  paymentDueCycleType: row.paymentDueCycleType,
  minimumPaymentPercent: row.minimumPaymentPercent?.toString() ?? null,
});

/** Adapter — the ONLY file that touches `prisma.billingSettings`. */
@Injectable()
export class PrismaBillingSettingsRepository implements BillingSettingsRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  async findByAccount(accountId: string): Promise<BillingSettingsProps | null> {
    const row = await this.prisma.billingSettings.findUnique({ where: { accountId } });
    return row ? toProps(row) : null;
  }

  async listByAccounts(
    accountIds: string[],
  ): Promise<(BillingSettingsProps & { accountId: string; autoPay: AutoPaySettings | null })[]> {
    if (accountIds.length === 0) return [];
    const rows = await this.prisma.billingSettings.findMany({
      where: { accountId: { in: accountIds } },
    });
    return rows.map((r) => ({
      accountId: r.accountId,
      ...toProps(r),
      autoPay: r.autoPaySince
        ? { fromAccountId: r.autoPayFromAccountId, since: r.autoPaySince }
        : null,
    }));
  }

  async setAutoPay(accountId: string, autoPay: AutoPaySettings | null): Promise<void> {
    const data = {
      autoPayFromAccountId: autoPay?.fromAccountId ?? null,
      autoPaySince: autoPay?.since ?? null,
    };
    await this.prisma.billingSettings.upsert({
      where: { accountId },
      create: { accountId, ...data },
      update: data,
    });
  }

  async listAutoPay(): Promise<(AutoPaySettings & { accountId: string; userId: string })[]> {
    const rows = await this.prisma.billingSettings.findMany({
      where: { autoPaySince: { not: null } },
      select: {
        accountId: true,
        autoPayFromAccountId: true,
        autoPaySince: true,
        account: { select: { userId: true } },
      },
    });
    return rows.map((r) => ({
      accountId: r.accountId,
      userId: r.account.userId,
      fromAccountId: r.autoPayFromAccountId,
      since: r.autoPaySince!,
    }));
  }

  async upsert(accountId: string, settings: Partial<BillingSettingsProps>): Promise<void> {
    await this.upsertWithTx(this.prisma, accountId, settings);
  }

  async upsertWithTx(
    tx: unknown,
    accountId: string,
    settings: Partial<BillingSettingsProps>,
  ): Promise<void> {
    const client = tx as PrismaService;
    await client.billingSettings.upsert({
      where: { accountId },
      create: {
        accountId,
        billingCycleDay: settings.billingCycleDay ?? null,
        cycleType: settings.cycleType ?? "BUSINESS_DAY",
        paymentMethod: settings.paymentMethod ?? "MANUAL",
        paymentDueDay: settings.paymentDueDay ?? null,
        paymentDueCycleType: settings.paymentDueCycleType ?? "BUSINESS_DAY",
        minimumPaymentPercent: settings.minimumPaymentPercent ?? null,
      },
      update: {
        ...(settings.billingCycleDay !== undefined
          ? { billingCycleDay: settings.billingCycleDay }
          : {}),
        ...(settings.cycleType !== undefined ? { cycleType: settings.cycleType } : {}),
        ...(settings.paymentMethod !== undefined ? { paymentMethod: settings.paymentMethod } : {}),
        ...(settings.paymentDueDay !== undefined ? { paymentDueDay: settings.paymentDueDay } : {}),
        ...(settings.paymentDueCycleType !== undefined
          ? { paymentDueCycleType: settings.paymentDueCycleType }
          : {}),
        ...(settings.minimumPaymentPercent !== undefined
          ? { minimumPaymentPercent: settings.minimumPaymentPercent }
          : {}),
      },
    });
  }
}
