import { randomUUID } from "node:crypto";

import { ConfigService } from "@nestjs/config";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { PrismaService } from "../../../../../src/infra/prisma/prisma.service";
import { buildUserRepo } from "../../../support/repositories";

/** Spec 043: `addHelpSeen` is one conditional UPDATE — appends once, never duplicates, and two
 * concurrent marks of different sections both stay. */
describe("PrismaUserRepository.addHelpSeen (integration)", () => {
  const prisma = new PrismaService(new ConfigService());
  const repo = buildUserRepo(prisma);
  const emails = [`help_${randomUUID()}@test.local`, `help_${randomUUID()}@test.local`];
  let userId = "";
  let otherId = "";

  beforeAll(async () => {
    await prisma.$connect();
    const make = (email: string) =>
      repo.create({ email, name: "Help", passwordHash: "x", birthDate: new Date("1990-01-01") });
    userId = (await make(emails[0]!)).id;
    otherId = (await make(emails[1]!)).id;
  });

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { email: { in: emails } } });
    await prisma.$disconnect();
  });

  const seen = async (id: string) =>
    (await prisma.user.findUniqueOrThrow({ where: { id } })).helpSeenSections;

  it("appends a section once, even when repeated", async () => {
    await repo.addHelpSeen(userId, "debts");
    await repo.addHelpSeen(userId, "debts");
    expect(await seen(userId)).toEqual(["debts"]);
  });

  it("keeps both of two concurrent marks and leaves other users alone", async () => {
    await Promise.all([
      repo.addHelpSeen(userId, "savings"),
      repo.addHelpSeen(userId, "installments"),
    ]);
    expect([...(await seen(userId))].sort()).toEqual(["debts", "installments", "savings"]);
    expect(await seen(otherId)).toEqual([]);
    const reloaded = await repo.findById(userId);
    expect([...reloaded!.toContract(0).helpSeen!].sort()).toEqual([
      "debts",
      "installments",
      "savings",
    ]);
  });
});
