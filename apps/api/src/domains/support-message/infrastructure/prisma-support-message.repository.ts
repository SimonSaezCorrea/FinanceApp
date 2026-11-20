import { Injectable } from "@nestjs/common";
import type { SupportMessage as SupportMessageRow } from "@prisma/client";

import { support } from "@finance/contracts";

import { PrismaService } from "../../../infra/prisma/prisma.service";
import type { SupportMessageRepositoryPort } from "../domain/ports/support-message.repository.port";
import {
  isHelp,
  type PlannedSupportMessage,
  type SupportMessageRecord,
} from "../domain/support-message";

/** The HELP types, derived from the contract's one rule (never a second list). */
const HELP_TYPES = support.supportMessageType.options.filter(isHelp);

function toRecord(row: SupportMessageRow): SupportMessageRecord {
  const hasTechnical =
    row.section !== null ||
    row.appVersion !== null ||
    row.browser !== null ||
    row.errorKind !== null ||
    row.errorCode !== null;
  return {
    id: row.id,
    userId: row.userId,
    type: row.type,
    subject: row.subject,
    body: row.body,
    status: row.status,
    answeredAt: row.answeredAt,
    technical: hasTechnical
      ? {
          section: row.section,
          appVersion: row.appVersion,
          browser: row.browser,
          errorKind: row.errorKind,
          errorCode: row.errorCode,
        }
      : null,
    teamNotifiedAt: row.teamNotifiedAt,
    notifyAttempts: row.notifyAttempts,
    createdAt: row.createdAt,
  };
}

/** Adapter — the ONLY file that queries the `support-message` table (Principle VI). */
@Injectable()
export class PrismaSupportMessageRepository implements SupportMessageRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  async createWithTx(tx: unknown, plan: PlannedSupportMessage): Promise<SupportMessageRecord> {
    const client = tx as PrismaService;
    const t = plan.technical;
    const row = await client.supportMessage.create({
      data: {
        userId: plan.userId,
        type: plan.type,
        subject: plan.subject,
        body: plan.body,
        section: t?.section ?? null,
        appVersion: t?.appVersion ?? null,
        browser: t?.browser ?? null,
        errorKind: t?.errorKind ?? null,
        errorCode: t?.errorCode ?? null,
      },
    });
    return toRecord(row);
  }

  async listForUser(userId: string): Promise<SupportMessageRecord[]> {
    const rows = await this.prisma.supportMessage.findMany({
      where: { userId },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });
    return rows.map(toRecord);
  }

  async findOwned(userId: string, id: string): Promise<SupportMessageRecord | null> {
    const row = await this.prisma.supportMessage.findFirst({ where: { id, userId } });
    return row ? toRecord(row) : null;
  }

  async deleteOwned(userId: string, id: string): Promise<boolean> {
    const { count } = await this.prisma.supportMessage.deleteMany({ where: { id, userId } });
    return count > 0;
  }

  async anonymizeOwned(userId: string, id: string): Promise<boolean> {
    const { count } = await this.prisma.supportMessage.updateMany({
      where: { id, userId },
      data: { userId: null },
    });
    return count > 0;
  }

  async deleteHelpForUserWithTx(tx: unknown, userId: string): Promise<number> {
    const client = tx as PrismaService;
    const { count } = await client.supportMessage.deleteMany({
      where: { userId, type: { in: HELP_TYPES } },
    });
    return count;
  }

  async findById(id: string): Promise<SupportMessageRecord | null> {
    const row = await this.prisma.supportMessage.findUnique({ where: { id } });
    return row ? toRecord(row) : null;
  }

  async listPendingNotification(
    createdBefore: Date,
    maxAttempts: number,
    limit: number,
  ): Promise<SupportMessageRecord[]> {
    const rows = await this.prisma.supportMessage.findMany({
      where: {
        teamNotifiedAt: null,
        notifyAttempts: { lt: maxAttempts },
        createdAt: { lt: createdBefore },
      },
      orderBy: { createdAt: "asc" },
      take: limit,
    });
    return rows.map(toRecord);
  }

  async markNotified(id: string, at: Date): Promise<void> {
    await this.prisma.supportMessage.updateMany({
      where: { id, teamNotifiedAt: null },
      data: { teamNotifiedAt: at },
    });
  }

  async recordNotifyFailure(id: string): Promise<void> {
    await this.prisma.supportMessage.updateMany({
      where: { id },
      data: { notifyAttempts: { increment: 1 } },
    });
  }

  async purgeAnsweredHelpBefore(cutoff: Date): Promise<number> {
    const { count } = await this.prisma.supportMessage.deleteMany({
      where: { type: { in: HELP_TYPES }, status: "ANSWERED", answeredAt: { lt: cutoff } },
    });
    return count;
  }
}
