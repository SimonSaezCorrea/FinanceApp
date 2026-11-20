import { randomUUID } from "node:crypto";

import { ConfigService } from "@nestjs/config";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { idempotency } from "@finance/contracts";

import { PrismaSupportMessageRepository } from "../../../../src/domains/support-message/infrastructure/prisma-support-message.repository";
import { helpRetentionCutoff } from "../../../../src/domains/support-message/domain/support-message";
import { PrismaService } from "../../../../src/infra/prisma/prisma.service";

/**
 * The `support-message` adapter against Postgres (specs/042): isolation, anonymizing, the
 * HELP-only deletions, the 6-month purge and the pending-notice queue. Requires a reachable DB.
 */
describe("PrismaSupportMessageRepository (integration)", () => {
  const prisma = new PrismaService(new ConfigService());
  const repo = new PrismaSupportMessageRepository(prisma);
  let a = "";
  let b = "";

  const plan = (userId: string, type: "SUPPORT" | "ADVICE" | "OTHER" | "BUG_REPORT") =>
    repo.createWithTx(prisma, { userId, type, subject: "s", body: "b", technical: null });

  beforeAll(async () => {
    const mk = () =>
      prisma.user.create({ data: { email: `int_${randomUUID()}@test.local`, name: "Int" } });
    a = (await mk()).id;
    b = (await mk()).id;
  });

  afterAll(async () => {
    await prisma.supportMessage.deleteMany({ where: { userId: { in: [a, b] } } });
    await prisma.user.deleteMany({ where: { id: { in: [a, b] } } });
    await prisma.$disconnect();
  });

  it("scopes reads and writes to the owner", async () => {
    const m = await plan(a, "SUPPORT");
    expect(await repo.findOwned(b, m.id)).toBeNull();
    expect(await repo.deleteOwned(b, m.id)).toBe(false);
    expect(await repo.anonymizeOwned(b, m.id)).toBe(false);
    expect((await repo.listForUser(a)).map((r) => r.id)).toContain(m.id);
    expect((await repo.listForUser(b)).map((r) => r.id)).not.toContain(m.id);
  });

  it("deletes only HELP messages for an account, and the user row going unlinks PRODUCT ones", async () => {
    const help = await plan(b, "OTHER");
    const product = await plan(b, "BUG_REPORT");
    expect(await repo.deleteHelpForUserWithTx(prisma, b)).toBeGreaterThanOrEqual(1);
    expect(await repo.findById(help.id)).toBeNull();
    await prisma.user.delete({ where: { id: b } });
    const kept = await repo.findById(product.id);
    expect(kept?.userId).toBeNull();
    b = "";
  });

  it("purges HELP messages answered over six months ago, nothing else", async () => {
    const old = await plan(a, "SUPPORT");
    const recent = await plan(a, "SUPPORT");
    const productOld = await plan(a, "ADVICE");
    await prisma.supportMessage.updateMany({
      where: { id: { in: [old.id, recent.id, productOld.id] } },
      data: { status: "ANSWERED" },
    });
    const sevenMonthsAgo = new Date(helpRetentionCutoff(new Date()).getTime() - 30 * 86_400_000);
    await prisma.supportMessage.updateMany({
      where: { id: { in: [old.id, productOld.id] } },
      data: { answeredAt: sevenMonthsAgo },
    });
    expect(
      await repo.purgeAnsweredHelpBefore(helpRetentionCutoff(new Date())),
    ).toBeGreaterThanOrEqual(1);
    expect(await repo.findById(old.id)).toBeNull();
    expect(await repo.findById(recent.id)).not.toBeNull();
    expect(await repo.findById(productOld.id)).not.toBeNull();
  });

  it("lists pending notices past the grace and stops after the attempts", async () => {
    const m = await plan(a, "SUPPORT");
    const later = new Date(Date.now() + 60_000);
    expect((await repo.listPendingNotification(later, 5, 500)).map((r) => r.id)).toContain(m.id);
    for (let i = 0; i < 5; i++) await repo.recordNotifyFailure(m.id);
    expect((await repo.listPendingNotification(later, 5, 500)).map((r) => r.id)).not.toContain(
      m.id,
    );
    await repo.markNotified(m.id, new Date());
    expect((await repo.findById(m.id))?.teamNotifiedAt).not.toBeNull();
  });

  it("the idempotency reservations keep at least the 24 hours the daily limit counts", () => {
    expect(idempotency.IDEMPOTENCY_RETENTION_HOURS).toBeGreaterThanOrEqual(24);
  });
});
