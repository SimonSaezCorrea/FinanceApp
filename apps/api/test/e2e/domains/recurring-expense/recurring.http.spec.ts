import { categoryIdFor } from "../../../integration/support/repositories";
import { randomUUID } from "node:crypto";

import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import cookieParser from "cookie-parser";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { generateRowId } from "../../../../src/infra/id/generate-row-id";
import { CommandBus } from "@nestjs/cqrs";

import { RecordDueRecurringExpensesCommand } from "../../../../src/domains/recurring-expense/application/commands/record-due-recurring-expenses.command";
import { AppModule } from "../../../../src/app.module";
import { AllExceptionsFilter } from "../../../../src/infra/http/all-exceptions.filter";
import { PrismaService } from "../../../../src/infra/prisma/prisma.service";

/**
 * E2E test (mirrors debts'/installments' pattern): full create/list/get/
 * update/delete HTTP flows through the migrated Facade controller — must
 * behave identically to the pre-migration `RecurringController`/
 * `RecurringService`. Requires a reachable Postgres (real test DB), not part
 * of `test:unit`.
 */
describe("Recurring HTTP (e2e)", () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const email = `e2e_recurring_${randomUUID()}@test.local`;
  const otherEmail = `e2e_recurring_other_${randomUUID()}@test.local`;
  const password = "Sup3rSecret!";
  let cookies: string[] = [];
  let recurringId: string;
  let foreignAccountId: string;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix("api/v1");
    app.use(cookieParser());
    app.useGlobalFilters(new AllExceptionsFilter());
    await app.init();
    prisma = app.get(PrismaService);

    const registerRes = await request(app.getHttpServer())
      .post("/api/v1/auth/register")
      .send({
        email,
        password,
        name: "E2E Recurring User",
        sensitiveDataConsent: true,
        birthDate: "1990-01-01",
        identifierValue: (() => {
          const b = String(Math.floor(1e6 + Math.random() * 24e6));
          let s = 0,
            m = 2;
          for (let i = b.length - 1; i >= 0; i--) {
            s += Number(b[i]) * m;
            m = m === 7 ? 2 : m + 1;
          }
          const r = 11 - (s % 11);
          return b + "-" + (r === 11 ? "0" : r === 10 ? "K" : String(r));
        })(),
      });
    cookies = registerRes.get("Set-Cookie") ?? [];

    const registerOther = await request(app.getHttpServer())
      .post("/api/v1/auth/register")
      .send({
        email: otherEmail,
        password,
        name: "Other",
        sensitiveDataConsent: true,
        birthDate: "1990-01-01",
        identifierValue: (() => {
          const b = String(Math.floor(1e6 + Math.random() * 24e6));
          let s = 0,
            m = 2;
          for (let i = b.length - 1; i >= 0; i--) {
            s += Number(b[i]) * m;
            m = m === 7 ? 2 : m + 1;
          }
          const r = 11 - (s % 11);
          return b + "-" + (r === 11 ? "0" : r === 10 ? "K" : String(r));
        })(),
      });
    const otherCookies = registerOther.get("Set-Cookie") ?? [];
    const otherAccount = await request(app.getHttpServer())
      .post("/api/v1/accounts")
      .set("Cookie", otherCookies)
      .send({ name: "Other's account", type: "CHECKING", currency: "CLP", accountNumber: "999" });
    foreignAccountId = otherAccount.body.id;
  });

  afterAll(async () => {
    await prisma.recurringExpense.deleteMany({ where: { user: { email } } });
    await prisma.transaction.deleteMany({ where: { user: { email } } });
    await prisma.bankAccount.deleteMany({ where: { user: { email: otherEmail } } });
    await prisma.user.deleteMany({ where: { email: { in: [email, otherEmail] } } });
    await app.close();
  });

  // Principle II: a body-supplied FK must be ownership-verified before persisting.
  it("rejects creating a recurring expense with another user's bankAccountId", async () => {
    const res = await request(app.getHttpServer())
      .post("/api/v1/recurring")
      .set("Cookie", cookies)
      .send({
        label: "Foreign-linked",
        amount: "1000",
        currency: "CLP",
        frequency: "MONTHLY",
        interval: 1,
        anchorDate: "2026-01-05T00:00:00.000Z",
        bankAccountId: foreignAccountId,
      });
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe("ACCOUNT_NOT_FOUND");
  });

  it("creates a recurring expense", async () => {
    const res = await request(app.getHttpServer())
      .post("/api/v1/recurring")
      .set("Cookie", cookies)
      .send({
        label: "Arriendo",
        amount: "520000",
        currency: "CLP",
        categoryId: await categoryIdFor(prisma, "HOUSING"),
        frequency: "MONTHLY",
        interval: 1,
        anchorDate: "2026-01-05T00:00:00.000Z",
      });
    expect(res.status).toBe(201);
    recurringId = res.body.id;
    expect(res.body.active).toBe(true);
    expect(typeof res.body.nextDueAt).toBe("string");
  });

  it("lists the user's recurring expenses", async () => {
    const res = await request(app.getHttpServer()).get("/api/v1/recurring").set("Cookie", cookies);
    expect(res.status).toBe(200);
    expect(res.body.map((r: { id: string }) => r.id)).toContain(recurringId);
  });

  it("returns RECURRING_NOT_FOUND for an unknown id", async () => {
    const res = await request(app.getHttpServer())
      // specs/016: a malformed id ("ghost") is now rejected earlier with
      // INVALID_ID_FORMAT — this well-formed UUID v7 exercises NOT_FOUND.
      .get("/api/v1/recurring/018f6b9a-2c3e-7c21-9e4a-1f2b3c4d5e6f")
      .set("Cookie", cookies);
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe("RECURRING_NOT_FOUND");
  });

  it("updates the recurring expense's scalar fields", async () => {
    const res = await request(app.getHttpServer())
      .patch(`/api/v1/recurring/${recurringId}`)
      .set("Cookie", cookies)
      .send({ active: false, label: "Arriendo depto" });
    expect(res.status).toBe(200);
    expect(res.body.active).toBe(false);
    expect(res.body.label).toBe("Arriendo depto");
  });

  it("rejects patching a recurring expense onto another user's bankAccountId", async () => {
    const res = await request(app.getHttpServer())
      .patch(`/api/v1/recurring/${recurringId}`)
      .set("Cookie", cookies)
      .send({ bankAccountId: foreignAccountId });
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe("ACCOUNT_NOT_FOUND");
  });

  it("deletes the recurring expense", async () => {
    const res = await request(app.getHttpServer())
      .delete(`/api/v1/recurring/${recurringId}`)
      .set("Cookie", cookies);
    expect(res.status).toBe(204);
  });

  it("returns RECURRING_NOT_FOUND for a deleted/unknown id", async () => {
    const res = await request(app.getHttpServer())
      .get(`/api/v1/recurring/${recurringId}`)
      .set("Cookie", cookies);
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe("RECURRING_NOT_FOUND");
  });

  describe("end date and linked payments", () => {
    const createSeries = (body: Record<string, unknown>) =>
      request(app.getHttpServer())
        .post("/api/v1/recurring")
        .set("Cookie", cookies)
        .send({
          label: "Spotify",
          amount: "6990",
          currency: "CLP",
          frequency: "MONTHLY",
          anchorDate: "2026-01-01T00:00:00.000Z",
          ...body,
        });

    it("a series that ended is FINISHED, with no next due date", async () => {
      const res = await createSeries({ endDate: "2026-04-01T00:00:00.000Z" });
      expect(res.status).toBe(201);
      expect(res.body.status).toBe("FINISHED");
      expect(res.body.nextDueAt).toBeNull();
      // Reopening it (endDate: null) brings it back.
      const reopened = await request(app.getHttpServer())
        .patch(`/api/v1/recurring/${res.body.id}`)
        .set("Cookie", cookies)
        .send({ endDate: null });
      expect(reopened.body.status).toBe("ACTIVE");
      expect(reopened.body.nextDueAt).not.toBeNull();
    });

    it("refuses an end before the first occurrence", async () => {
      const res = await createSeries({ endDate: "2025-12-01T00:00:00.000Z" });
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe("RECURRING_END_BEFORE_START");
    });

    it("a movement can be linked to one of the user's own series, never to another's", async () => {
      const series = (await createSeries({})).body;
      const accounts = await request(app.getHttpServer())
        .get("/api/v1/accounts")
        .set("Cookie", cookies);
      const cash = accounts.body.find((a: { type: string }) => a.type === "CASH");
      const movement = (recurringExpenseId: string) =>
        request(app.getHttpServer())
          .post("/api/v1/transactions")
          .set("Cookie", cookies)
          .set("Idempotency-Key", randomUUID())
          .send({
            type: "EXPENSE",
            amount: "6990",
            currency: "CLP",
            occurredAt: "2026-01-01T00:00:00.000Z",
            bankAccountId: cash.id,
            recurringExpenseId,
          });
      const linked = await movement(series.id);
      expect(linked.status).toBe(201);
      expect(linked.body.recurringExpenseId).toBe(series.id);
      const foreign = await movement(generateRowId());
      expect(foreign.status).toBe(404);
      expect(foreign.body.error.code).toBe("RECURRING_NOT_FOUND");
      await prisma.transaction.deleteMany({ where: { recurringExpenseId: series.id } });
    });
  });

  describe("recording itself", () => {
    // Far ahead, so no other suite's series sharing this database is due by then.
    const DUE = "2030-07-05";
    const at = (iso: string) => new Date(iso);
    const run = (now: string) =>
      app.get(CommandBus).execute(new RecordDueRecurringExpensesCommand(at(now)));
    let accountId: string;

    const newAccount = async (body: Record<string, unknown> = {}) =>
      (
        await request(app.getHttpServer())
          .post("/api/v1/accounts")
          .set("Cookie", cookies)
          .send({
            name: `Cuenta ${randomUUID().slice(0, 8)}`,
            type: "CHECKING",
            currency: "CLP",
            accountNumber: "1234",
            initialBalance: "100000",
            ...body,
          })
      ).body.id as string;
    const post = (body: Record<string, unknown> = {}) =>
      request(app.getHttpServer())
        .post("/api/v1/recurring")
        .set("Cookie", cookies)
        .send({
          label: "Arriendo",
          amount: "1000",
          currency: "CLP",
          frequency: "MONTHLY",
          // A summer midnight in Chile: in July the same hour is the evening before.
          anchorDate: "2026-01-05T03:00:00.000Z",
          bankAccountId: accountId,
          autoRecord: true,
          ...body,
        });
    /** A recording series with every date before DUE already taken care of. */
    const series = async (body: Record<string, unknown> = {}) => {
      const res = await post(body);
      expect(res.status).toBe(201);
      await prisma.recurringExpense.update({
        where: { id: res.body.id },
        data: { autoRecordedThrough: at("2030-07-04T00:00:00Z") },
      });
      return res.body.id as string;
    };
    const payments = (id: string) =>
      prisma.transaction.findMany({
        where: { recurringExpenseId: id },
        orderBy: { occurredAt: "asc" },
      });
    const balance = async () =>
      Number(
        (await prisma.bankAccount.findUniqueOrThrow({ where: { id: accountId } })).currentBalance,
      );

    beforeEach(async () => {
      await prisma.recurringExpense.deleteMany({ where: { user: { email } } });
      accountId = await newAccount();
    });

    it("records the due date once, with two runs at the same time, and moves the balance", async () => {
      const id = await series();
      await run("2030-07-05T02:00:00Z"); // still the 4th in Chile
      expect(await payments(id)).toHaveLength(0);
      await Promise.all([run(`${DUE}T13:10:00Z`), run(`${DUE}T13:10:00Z`)]);
      await run(`${DUE}T19:10:00Z`);
      const rows = await payments(id);
      expect(rows.map((r) => r.occurredAt.toISOString())).toEqual([`${DUE}T12:00:00.000Z`]);
      expect(rows[0]).toMatchObject({ type: "EXPENSE", description: "Arriendo" });
      expect(await balance()).toBe(99000);

      // Deleting it is the person's call: it doesn't come back.
      await prisma.transaction.delete({ where: { id: rows[0]!.id } });
      await run(`${DUE}T23:10:00Z`);
      expect(await payments(id)).toHaveLength(0);
    });

    it("doesn't repeat a payment already linked by hand a few days off", async () => {
      const id = await series();
      const manual = await request(app.getHttpServer())
        .post("/api/v1/transactions")
        .set("Cookie", cookies)
        .set("Idempotency-Key", randomUUID())
        .send({
          type: "EXPENSE",
          amount: "1000",
          currency: "CLP",
          occurredAt: "2030-07-02T04:00:00.000Z",
          bankAccountId: accountId,
          recurringExpenseId: id,
        });
      expect(manual.status).toBe(201);
      await run(`${DUE}T13:10:00Z`);
      expect(await payments(id)).toHaveLength(1);
      await run("2030-08-05T13:10:00Z");
      expect(await payments(id)).toHaveLength(2);
    });

    it("keeps why it failed, retries, and doesn't stop the others", async () => {
      const prepaid = await newAccount({ type: "PREPAID", initialBalance: "0" });
      const poor = await series({ bankAccountId: prepaid });
      const fine = await series();
      await run(`${DUE}T13:10:00Z`);
      expect(await payments(poor)).toHaveLength(0);
      expect(await payments(fine)).toHaveLength(1);
      const read = async () =>
        (await request(app.getHttpServer()).get(`/api/v1/recurring/${poor}`).set("Cookie", cookies))
          .body.autoRecordError;
      expect(await read()).toBe("PREPAID_INSUFFICIENT_BALANCE");

      await prisma.bankAccount.update({ where: { id: prepaid }, data: { currentBalance: 5000 } });
      await run("2030-07-06T13:10:00Z");
      const [paid] = await payments(poor);
      expect(paid!.occurredAt.toISOString()).toBe(`${DUE}T12:00:00.000Z`);
      expect(await read()).toBeNull();
    });

    it("refuses to record itself without an account or in another currency; off is the default", async () => {
      expect((await post({ bankAccountId: undefined })).body.error.code).toBe(
        "RECURRING_AUTO_ACCOUNT_REQUIRED",
      );
      expect((await post({ currency: "USD" })).body.error.code).toBe(
        "RECURRING_AUTO_CURRENCY_MISMATCH",
      );
      expect((await post({ autoRecord: undefined })).body.autoRecord).toBe(false);
    });
  });
});
