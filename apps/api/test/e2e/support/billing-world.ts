import { randomUUID } from "node:crypto";

import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import cookieParser from "cookie-parser";
import request from "supertest";
import { expect } from "vitest";

import { AppModule } from "../../../src/app.module";
import { AllExceptionsFilter } from "../../../src/infra/http/all-exceptions.filter";
import { PrismaService } from "../../../src/infra/prisma/prisma.service";
import { randomValidRut } from "./rut";

const DAY = 24 * 3_600_000;

/** A moment `n` days from now (negative = past). */
export const inDays = (n: number): Date => new Date(Date.now() + n * DAY);
const iso = (d: Date): string => d.toISOString();

/** A signed-in person with the accounts a statement needs, for the specs that bill, pay and
 * correct statements over HTTP (spec 045). Each card gets its own account, so tests don't mix. */
export class BillingWorld {
  cookies: string[] = [];
  private readonly email = `e2e_billing_${randomUUID()}@test.local`;

  private constructor(
    readonly app: INestApplication,
    readonly prisma: PrismaService,
  ) {}

  static async start(): Promise<BillingWorld> {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    const app = moduleRef.createNestApplication();
    app.setGlobalPrefix("api/v1");
    app.use(cookieParser());
    app.useGlobalFilters(new AllExceptionsFilter());
    await app.init();
    const world = new BillingWorld(app, app.get(PrismaService));
    world.cookies = await world.register(world.email);
    return world;
  }

  async register(email: string): Promise<string[]> {
    const res = await request(this.app.getHttpServer()).post("/api/v1/auth/register").send({
      email,
      password: "Sup3rSecret!",
      name: "E2E Billing User",
      sensitiveDataConsent: true,
      birthDate: "1990-01-01",
      identifierValue: randomValidRut(),
    });
    return res.get("Set-Cookie") ?? [];
  }

  async stop(extraEmails: string[] = []): Promise<void> {
    const user = { email: { in: [this.email, ...extraEmails] } };
    await this.prisma.transaction.deleteMany({ where: { user } });
    await this.prisma.creditStatement.deleteMany({ where: { account: { user } } });
    await this.prisma.bankAccount.deleteMany({ where: { user } });
    await this.prisma.user.deleteMany({ where: user });
    await this.app.close();
  }

  call(method: "get" | "post" | "put" | "patch" | "delete", path: string, body?: object) {
    const req = request(this.app.getHttpServer())
      [method](`/api/v1${path}`)
      .set("Cookie", this.cookies)
      .set("Idempotency-Key", randomUUID());
    return body === undefined ? req : req.send(body);
  }

  async source(fields: object = {}): Promise<string> {
    const res = await this.call("post", "/accounts", {
      name: "Cuenta Corriente",
      type: "CHECKING",
      currency: "CLP",
      accountNumber: "123",
      initialBalance: "1000000",
      ...fields,
    });
    expect(res.status).toBe(201);
    return res.body.id;
  }

  async card(limit = "900000"): Promise<{ accountId: string; cardId: string }> {
    const res = await this.call("post", "/accounts", {
      name: "Visa",
      type: "CREDIT_CARD",
      currency: "CLP",
      cards: [
        {
          name: "Visa",
          kind: "CREDIT",
          last4: "7774",
          expiryMonth: 6,
          expiryYear: 2031,
          limits: [
            { currency: "CLP", limitAmount: limit },
            { currency: "USD", limitAmount: "100" },
          ],
        },
      ],
    });
    expect(res.status).toBe(201);
    return { accountId: res.body.id, cardId: res.body.cards[0].id };
  }

  expense(card: { accountId: string; cardId: string }, amount: string, at: Date, extra = {}) {
    return this.call("post", "/transactions", {
      type: "EXPENSE",
      amount,
      currency: "CLP",
      occurredAt: iso(at),
      bankAccountId: card.accountId,
      cardId: card.cardId,
      description: "Gasto",
      ...extra,
    });
  }

  /** Closes the open period: 40 days ago to 10 days ago, due in `dueIn` days. */
  async bill(accountId: string, dueIn: number, from = -40, to = -10): Promise<string> {
    const res = await this.call("post", `/accounts/${accountId}/generate-statements`, {
      periodStart: iso(inDays(from)),
      closedAt: iso(inDays(to)),
      dueDate: iso(inDays(dueIn)),
    });
    expect(res.status).toBe(201);
    const closed = res.body
      .filter(
        (s: { closedAt: string | null; currency: string }) => s.closedAt && s.currency === "CLP",
      )
      .sort((a: { closedAt: string }, b: { closedAt: string }) =>
        b.closedAt.localeCompare(a.closedAt),
      );
    return closed[0].id;
  }

  async pay(accountId: string, statementId: string, fromAccountId: string, amount?: string) {
    const res = await this.call(
      "post",
      `/accounts/${accountId}/credit-statements/${statementId}/pay`,
      { fromAccountId, ...(amount ? { amount } : {}) },
    );
    expect(res.status).toBe(201);
    return res.body;
  }

  async statement(accountId: string, statementId: string) {
    const res = await this.call("get", `/accounts/${accountId}/credit-statements`);
    return res.body.find((s: { id: string }) => s.id === statementId);
  }

  async open(accountId: string, currency = "CLP") {
    const res = await this.call("get", `/accounts/${accountId}/credit-statements`);
    return res.body.find(
      (s: { closedAt: string | null; currency: string }) =>
        s.closedAt === null && s.currency === currency,
    );
  }

  async balance(accountId: string): Promise<number> {
    return Number((await this.call("get", `/accounts/${accountId}`)).body.currentBalance);
  }

  async used(accountId: string): Promise<number> {
    return Number((await this.call("get", `/accounts/${accountId}`)).body.creditUsed);
  }

  /**
   * SC-004, to the peso: the card's used credit is what its movements add up to (each payment is
   * an INCOME there), a source's balance is its opening one plus its movements, and a statement
   * paid in full is worth what it holds and what was paid for it.
   */
  async expectSquare(cardAccountId: string, sourceIds: string[]): Promise<void> {
    const net = async (bankAccountId: string) => {
      const rows = await this.prisma.transaction.findMany({
        where: { bankAccountId, currency: "CLP" },
      });
      return rows.reduce((sum, r) => sum + Number(r.amount) * (r.type === "INCOME" ? 1 : -1), 0);
    };
    expect((await this.used(cardAccountId)) + (await net(cardAccountId))).toBe(0);
    for (const id of sourceIds) {
      const row = await this.prisma.bankAccount.findUniqueOrThrow({ where: { id } });
      expect(Number(row.currentBalance)).toBe(Number(row.initialBalance) + (await net(id)));
    }
    const paid = await this.prisma.creditStatement.findMany({
      where: { accountId: cardAccountId, paidAt: { not: null }, currency: "CLP" },
      include: { linkedTransactions: true, paidTransaction: true },
    });
    for (const s of paid) {
      const held = s.linkedTransactions.reduce(
        (sum, r) => sum + Number(r.amount) * (r.type === "EXPENSE" ? 1 : -1),
        Number(s.carriedOverAmount) - Number(s.prepaidAmount),
      );
      expect(Number(s.amount)).toBe(held);
      if (s.paidTransaction) expect(Number(s.paidTransaction.amount)).toBe(Number(s.paidAmount));
    }
  }
}
