import { randomUUID } from "node:crypto";

import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { InMemoryEmailSender } from "../../../../src/infra/email/senders/in-memory-email.sender";
import { PrismaService } from "../../../../src/infra/prisma/prisma.service";
import { appWithOutbox, waitForEmail } from "../../support/email-outbox";
import { randomValidRut } from "../../support/rut";

/**
 * Support messages over HTTP (specs/042): sending with and without technical data, the team's
 * email and its reply address, replays, validation, "Mis mensajes", deleting by class, isolation
 * between people, the daily limit and account deletion. Requires a reachable Postgres.
 */
describe("Support messages HTTP (e2e)", () => {
  let app: INestApplication;
  let outbox: InMemoryEmailSender;
  let prisma: PrismaService;
  const emails = [`e2e_${randomUUID()}@test.local`, `e2e_${randomUUID()}@test.local`];
  const password = "Sup3rSecret!";
  let cookies: string[] = [];
  let otherCookies: string[] = [];
  let userId = "";

  const api = () => request(app.getHttpServer());
  const INBOX = "contacto@mifik.cl";

  async function register(email: string): Promise<string[]> {
    const res = await api().post("/api/v1/auth/register").send({
      email,
      password,
      name: "Ana Soporte",
      sensitiveDataConsent: true,
      birthDate: "1990-01-01",
      identifierValue: randomValidRut(),
    });
    expect(res.status).toBe(201);
    return res.get("Set-Cookie") ?? [];
  }

  const send = (body: object, c = cookies, key: string = randomUUID()) =>
    api().post("/api/v1/support/messages").set("Cookie", c).set("Idempotency-Key", key).send(body);

  const message = (overrides: object = {}) => ({
    type: "BUG_REPORT",
    subject: "No carga Cuentas",
    body: "Al abrir Cuentas aparece un error.",
    technical: {
      section: "/accounts/:id",
      appVersion: "v1.5",
      error: { kind: "SERVER", code: "INTERNAL_ERROR" },
    },
    ...overrides,
  });

  beforeAll(async () => {
    ({ app, outbox } = await appWithOutbox());
    prisma = app.get(PrismaService);
    cookies = await register(emails[0]!);
    otherCookies = await register(emails[1]!);
    const user = await prisma.user.findUniqueOrThrow({ where: { email: emails[0]! } });
    userId = user.id;
    // The reply address is the CONFIRMED email only.
    await prisma.user.update({ where: { id: userId }, data: { emailVerified: new Date() } });
  });

  afterAll(async () => {
    await prisma.supportMessage.deleteMany({ where: { userId: { in: [userId] } } });
    for (const email of emails) {
      await prisma.bankAccount.deleteMany({ where: { user: { email } } });
      await prisma.user.deleteMany({ where: { email } });
    }
    await app.close();
  });

  it("saves a message and emails the team, the reply going to the person (US1)", async () => {
    const res = await send(message());
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      type: "BUG_REPORT",
      class: "PRODUCT",
      status: "RECEIVED",
      technical: {
        section: "/accounts/:id",
        appVersion: "v1.5",
        errorKind: "SERVER",
        errorCode: "INTERNAL_ERROR",
      },
      answeredAt: null,
    });
    const email = await waitForEmail(outbox, INBOX, "support-message", "No carga Cuentas");
    expect(email.replyTo).toBe(emails[0]);
    expect(email.text).toContain("Al abrir Cuentas aparece un error.");
    expect(email.text).toContain("INTERNAL_ERROR");
    const row = await prisma.supportMessage.findUniqueOrThrow({ where: { id: res.body.id } });
    // The row holds no name or email of the person.
    expect(JSON.stringify(row)).not.toContain(emails[0]);
  });

  it("without technical data stores none, browser included (FR-004)", async () => {
    const res = await send(message({ type: "SUPPORT", subject: "Sin datos", technical: null }));
    expect(res.status).toBe(201);
    expect(res.body.technical).toBeNull();
    const row = await prisma.supportMessage.findUniqueOrThrow({ where: { id: res.body.id } });
    expect([row.section, row.appVersion, row.browser, row.errorCode]).toEqual([
      null,
      null,
      null,
      null,
    ]);
  });

  it("the same key ten times is one message (SC-005)", async () => {
    const key = randomUUID();
    const before = await prisma.supportMessage.count({ where: { userId } });
    const ids = new Set<string>();
    for (let i = 0; i < 10; i++) {
      const res = await send(message({ subject: "Repetido" }), cookies, key);
      expect(res.status).toBe(201);
      ids.add(res.body.id as string);
    }
    expect(ids.size).toBe(1);
    expect(await prisma.supportMessage.count({ where: { userId } })).toBe(before + 1);
  });

  it("refuses a missing key, extra fields and a section with a query", async () => {
    const noKey = await api()
      .post("/api/v1/support/messages")
      .set("Cookie", cookies)
      .send(message());
    expect(noKey.status).toBe(400);
    expect((await send({ ...message(), amount: "45252" })).status).toBe(400);
    expect(
      (await send(message({ technical: { section: "/accounts?id=1", appVersion: null } }))).status,
    ).toBe(400);
  });

  it("lists only the person's messages, newest first, and deletes by class (US2, FR-020)", async () => {
    const list = await api().get("/api/v1/support/messages").set("Cookie", cookies);
    expect(list.status).toBe(200);
    const items = list.body.items as { id: string; class: string; createdAt: string }[];
    expect(items.length).toBeGreaterThanOrEqual(3);
    const times = items.map((m) => m.createdAt);
    expect([...times].sort().reverse()).toEqual(times);

    const others = await api().get("/api/v1/support/messages").set("Cookie", otherCookies);
    expect(others.body.items).toEqual([]);

    const help = items.find((m) => m.class === "HELP")!;
    const product = items.find((m) => m.class === "PRODUCT")!;
    // Someone else can't touch it.
    expect(
      (await api().delete(`/api/v1/support/messages/${help.id}`).set("Cookie", otherCookies))
        .status,
    ).toBe(404);
    expect(
      (await api().delete(`/api/v1/support/messages/${help.id}`).set("Cookie", cookies)).status,
    ).toBe(204);
    expect(await prisma.supportMessage.findUnique({ where: { id: help.id } })).toBeNull();
    expect(
      (await api().delete(`/api/v1/support/messages/${product.id}`).set("Cookie", cookies)).status,
    ).toBe(204);
    const kept = await prisma.supportMessage.findUniqueOrThrow({ where: { id: product.id } });
    expect(kept.userId).toBeNull();
    // A second attempt finds nothing (Principle VII, form (a)).
    expect(
      (await api().delete(`/api/v1/support/messages/${product.id}`).set("Cookie", cookies)).status,
    ).toBe(404);
  });

  it("the status changed by the team shows, and answering dates itself (trigger)", async () => {
    const res = await send(message({ type: "OTHER", subject: "Estado" }), otherCookies);
    expect(res.status).toBe(201);
    await prisma.supportMessage.update({
      where: { id: res.body.id },
      data: { status: "ANSWERED" },
    });
    const list = await api().get("/api/v1/support/messages").set("Cookie", otherCookies);
    const item = (list.body.items as { id: string; status: string; answeredAt: string }[]).find(
      (m) => m.id === res.body.id,
    )!;
    expect(item.status).toBe("ANSWERED");
    expect(item.answeredAt).not.toBeNull();
    await prisma.supportMessage.update({
      where: { id: res.body.id },
      data: { status: "IN_REVIEW" },
    });
    const row = await prisma.supportMessage.findUniqueOrThrow({ where: { id: res.body.id } });
    expect(row.answeredAt).toBeNull();
  });

  it("refuses the sixth message in 24 hours, deleting doesn't return quota (US4)", async () => {
    // The person has sent 3 so far today (the replayed one counts once, the refused ones not at
    // all); two more fit.
    expect((await send(message({ subject: "Cuarto" }))).status).toBe(201);
    expect((await send(message({ subject: "Quinto" }))).status).toBe(201);
    const sixth = await send(message({ subject: "Sexto" }));
    expect(sixth.status).toBe(429);
    expect(sixth.body.error.code).toBe("SUPPORT_MESSAGE_LIMIT_REACHED");
    expect(Date.parse(sixth.body.error.details.retryAt)).toBeGreaterThan(Date.now());
    // Deleting one doesn't free a slot.
    const list = await api().get("/api/v1/support/messages").set("Cookie", cookies);
    const anyId = (list.body.items as { id: string }[])[0]!.id;
    await api().delete(`/api/v1/support/messages/${anyId}`).set("Cookie", cookies);
    expect((await send(message({ subject: "Sexto otra vez" }))).status).toBe(429);
  });

  it("deleting the account deletes HELP messages and leaves PRODUCT ones anonymous (US5)", async () => {
    const res = await send(message({ type: "ADVICE", subject: "Idea" }), otherCookies);
    const helpRes = await send(message({ type: "SUPPORT", subject: "Ayuda" }), otherCookies);
    const other = await prisma.user.findUniqueOrThrow({ where: { email: emails[1]! } });
    const del = await api()
      .post("/api/v1/auth/me/delete-account")
      .set("Cookie", otherCookies)
      .send({ password });
    expect(del.status).toBeLessThan(300);
    expect(await prisma.supportMessage.findUnique({ where: { id: helpRes.body.id } })).toBeNull();
    const kept = await prisma.supportMessage.findUniqueOrThrow({ where: { id: res.body.id } });
    expect(kept.userId).toBeNull();
    expect(await prisma.supportMessage.count({ where: { userId: other.id } })).toBe(0);
  });
});
