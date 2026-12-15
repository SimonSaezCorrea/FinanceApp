import { randomUUID } from "node:crypto";

import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import cookieParser from "cookie-parser";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { reference } from "@finance/contracts";

import { AppModule } from "../../../../src/app.module";
import { AllExceptionsFilter } from "../../../../src/infra/http/all-exceptions.filter";
import { PrismaService } from "../../../../src/infra/prisma/prisma.service";
import { categoryIdFor } from "../../../integration/support/repositories";
import { randomValidRut } from "../../support/rut";

/** specs/044 — a person's own categories: create, privacy, use, edit, delete with reassignment. */
describe("Custom categories HTTP (e2e)", () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const emails = [`e2e_cc_a_${randomUUID()}@test.local`, `e2e_cc_b_${randomUUID()}@test.local`];
  const cookies: string[][] = [[], []];
  const cashId: string[] = [];

  const http = () => request(app.getHttpServer());
  const create = (who: 0 | 1, body: object) =>
    http().post("/api/v1/categories").set("Cookie", cookies[who]).send(body);
  const spend = (who: 0 | 1, categoryId: string | null, type: "EXPENSE" | "INCOME" = "EXPENSE") =>
    http()
      .post("/api/v1/transactions")
      .set("Cookie", cookies[who])
      .set("Idempotency-Key", randomUUID())
      .send({
        bankAccountId: cashId[who],
        type,
        amount: "1000",
        currency: "CLP",
        occurredAt: new Date().toISOString(),
        categoryId,
      });

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix("api/v1");
    app.use(cookieParser());
    app.useGlobalFilters(new AllExceptionsFilter());
    await app.init();
    prisma = app.get(PrismaService);
    for (const i of [0, 1] as const) {
      const res = await http().post("/api/v1/auth/register").send({
        email: emails[i],
        password: "Sup3rSecret!",
        name: "E2E Custom Categories",
        sensitiveDataConsent: true,
        birthDate: "1990-01-01",
        identifierValue: randomValidRut(),
      });
      cookies[i] = res.get("Set-Cookie") ?? [];
      const accounts = await http().get("/api/v1/accounts").set("Cookie", cookies[i]);
      cashId[i] = accounts.body[0].id;
    }
  });

  afterAll(async () => {
    await prisma.transaction.deleteMany({ where: { user: { email: { in: emails } } } });
    await prisma.bankAccount.deleteMany({ where: { user: { email: { in: emails } } } });
    await prisma.user.deleteMany({ where: { email: { in: emails } } }); // cascades their categories
    await app.close();
  });

  it("creates one, returns it with name and icon, and only its owner lists it", async () => {
    const res = await create(0, { name: "  Mascota  ", icon: "paw-print", kind: "EXPENSE" });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      name: "Mascota",
      icon: "paw-print",
      kind: "EXPENSE",
      code: null,
      isCustom: true,
    });
    const mine = await http().get("/api/v1/categories").set("Cookie", cookies[0]);
    expect(mine.body.find((c: { id: string }) => c.id === res.body.id)).toMatchObject({
      usageCount: 0,
    });
    const theirs = await http().get("/api/v1/categories").set("Cookie", cookies[1]);
    expect(theirs.body.find((c: { id: string }) => c.id === res.body.id)).toBeUndefined();
    // …and the other person can neither use, edit, inspect nor delete it.
    expect((await spend(1, res.body.id)).body.error.code).toBe("CATEGORY_NOT_FOUND");
    for (const r of [
      await http()
        .patch(`/api/v1/categories/${res.body.id}`)
        .set("Cookie", cookies[1])
        .send({ icon: "star" }),
      await http()
        .get(`/api/v1/categories/${res.body.id}/deletion-impact`)
        .set("Cookie", cookies[1]),
      await http()
        .delete(`/api/v1/categories/${res.body.id}`)
        .set("Cookie", cookies[1])
        .send({ replaceWith: null }),
    ])
      expect(r.status).toBe(404);
  });

  it("is offered only for its type", async () => {
    const own = (await create(0, { name: "Solo gastos", icon: "star", kind: "EXPENSE" })).body;
    expect((await spend(0, own.id)).status).toBe(201);
    const income = await spend(0, own.id, "INCOME");
    expect(income.status).toBe(400);
    expect(income.body.error.code).toBe("CATEGORY_NOT_ALLOWED");
  });

  it("refuses repeated names, catalogue names in either language, and bad input", async () => {
    await create(0, { name: "Repetida", icon: "star", kind: "BOTH" });
    expect(
      (await create(0, { name: "  repetida ", icon: "star", kind: "BOTH" })).body.error.code,
    ).toBe("CATEGORY_NAME_TAKEN");
    expect((await create(1, { name: "repetida", icon: "star", kind: "BOTH" })).status).toBe(201);
    for (const name of ["supermercado", "Groceries", "EDUCACION"])
      expect((await create(0, { name, icon: "star", kind: "BOTH" })).body.error.code).toBe(
        "CATEGORY_NAME_TAKEN",
      );
    expect((await create(0, { name: "", icon: "star", kind: "BOTH" })).status).toBe(400);
    expect((await create(0, { name: "ok", icon: "no-such-icon", kind: "BOTH" })).status).toBe(400);
  });

  it("refuses a type that would orphan what already uses it, and edits the rest", async () => {
    const own = (await create(0, { name: "Mixta", icon: "star", kind: "BOTH" })).body;
    await spend(0, own.id, "INCOME");
    const blocked = await http()
      .patch(`/api/v1/categories/${own.id}`)
      .set("Cookie", cookies[0])
      .send({ kind: "EXPENSE" });
    expect(blocked.status).toBe(409);
    expect(blocked.body.error.code).toBe("CATEGORY_KIND_IN_USE");
    const renamed = await http()
      .patch(`/api/v1/categories/${own.id}`)
      .set("Cookie", cookies[0])
      .send({ name: "Mixta 2", icon: "gem" });
    expect(renamed.body).toMatchObject({ name: "Mixta 2", icon: "gem", kind: "BOTH" });
    // a catalogue row is not editable
    const catalogue = await categoryIdFor(prisma, "SUPERMARKET");
    expect(
      (
        await http()
          .patch(`/api/v1/categories/${catalogue}`)
          .set("Cookie", cookies[0])
          .send({ icon: "gem" })
      ).status,
    ).toBe(404);
  });

  it("deletes with reassignment, reports the impact first, and a repeat finds nothing", async () => {
    const own = (await create(0, { name: "Para borrar", icon: "star", kind: "EXPENSE" })).body;
    const target = await categoryIdFor(prisma, "SUPERMARKET");
    const tx = (await spend(0, own.id)).body;
    await spend(0, own.id);
    const impact = await http()
      .get(`/api/v1/categories/${own.id}/deletion-impact`)
      .set("Cookie", cookies[0]);
    expect(impact.body).toMatchObject({
      transactions: 2,
      installmentPlans: 0,
      recurring: 0,
      templates: 0,
      hasExpense: true,
      hasIncome: false,
    });

    // a replacement of the wrong type and itself are refused
    const wrong = await categoryIdFor(prisma, "SALARY");
    for (const bad of [wrong, own.id])
      expect(
        (
          await http()
            .delete(`/api/v1/categories/${own.id}`)
            .set("Cookie", cookies[0])
            .send({ replaceWith: bad })
        ).status,
      ).toBe(400);

    const del = await http()
      .delete(`/api/v1/categories/${own.id}`)
      .set("Cookie", cookies[0])
      .send({ replaceWith: target });
    expect(del.status).toBe(204);
    expect((await prisma.transaction.findUnique({ where: { id: tx.id } }))?.categoryId).toBe(
      target,
    );
    expect(
      (
        await http()
          .delete(`/api/v1/categories/${own.id}`)
          .set("Cookie", cookies[0])
          .send({ replaceWith: target })
      ).status,
    ).toBe(404);
  });

  it("can leave what used it without a category, and survives concurrent deletes", async () => {
    const own = (await create(0, { name: "Sin destino", icon: "star", kind: "EXPENSE" })).body;
    const tx = (await spend(0, own.id)).body;
    const results = await Promise.all(
      Array.from({ length: 5 }, () =>
        http()
          .delete(`/api/v1/categories/${own.id}`)
          .set("Cookie", cookies[0])
          .send({ replaceWith: null }),
      ),
    );
    expect(results.filter((r) => r.status === 204)).toHaveLength(1);
    expect(results.filter((r) => r.status === 404)).toHaveLength(4);
    expect((await prisma.transaction.findUnique({ where: { id: tx.id } }))?.categoryId).toBeNull();
  });

  it("stops at the limit of own categories, even when created at once", async () => {
    const before = await prisma.category.count({ where: { user: { email: emails[1] } } });
    const results = await Promise.all(
      Array.from({ length: 34 }, (_, i) =>
        create(1, { name: `Cat ${i}`, icon: "star", kind: "BOTH" }),
      ),
    );
    expect(results.filter((r) => r.status === 201)).toHaveLength(
      reference.CUSTOM_CATEGORY_LIMIT - before,
    );
    expect(results.find((r) => r.status === 409)?.body.error.code).toBe("CATEGORY_LIMIT_REACHED");
    expect(await prisma.category.count({ where: { user: { email: emails[1] } } })).toBe(
      reference.CUSTOM_CATEGORY_LIMIT,
    );
  });

  it("hides a catalogue category and changes its type for one person only", async () => {
    const transportId = await categoryIdFor(prisma, "TRANSPORT");
    const patch = (who: 0 | 1, id: string, body: object) =>
      http().patch(`/api/v1/categories/${id}/preference`).set("Cookie", cookies[who]).send(body);
    const find = async (who: 0 | 1, id: string) =>
      (await http().get("/api/v1/categories").set("Cookie", cookies[who])).body.find(
        (c: { id: string }) => c.id === id,
      );

    const hidden = await patch(0, transportId, { hidden: true });
    expect(hidden.status).toBe(200);
    expect(hidden.body.hidden).toBe(true);
    expect((await find(1, transportId)).hidden).toBeUndefined();

    const income = await patch(0, transportId, { kind: "BOTH" });
    expect(income.body).toMatchObject({ kind: "BOTH", kindOverridden: true, hidden: true });
    expect((await spend(0, transportId, "INCOME")).status).toBe(201);
    expect((await spend(1, transportId, "INCOME")).status).toBe(400);

    // Back to the catalogue type is refused while an income uses it.
    const back = await patch(0, transportId, { kind: null });
    expect(back.status).toBe(409);
    expect(back.body.error.code).toBe("CATEGORY_KIND_IN_USE");
  });

  it("hides and retypes the person's own category like a catalogue one", async () => {
    const created = await create(0, { name: "Plantas", icon: "star", kind: "EXPENSE" });
    const id = created.body.id;
    const patch = (body: object) =>
      http().patch(`/api/v1/categories/${id}/preference`).set("Cookie", cookies[0]).send(body);
    const hidden = await patch({ hidden: true });
    expect(hidden.status).toBe(200);
    expect(hidden.body).toMatchObject({ hidden: true, kind: "EXPENSE", isCustom: true });
    const retyped = await patch({ kind: "BOTH" });
    expect(retyped.body).toMatchObject({ kind: "BOTH", hidden: true });
    expect((await spend(0, id, "INCOME")).status).toBe(201);
    expect((await patch({ kind: "EXPENSE" })).body.error.code).toBe("CATEGORY_KIND_IN_USE");
    // Someone else's category answers 404 for them.
    expect(
      (
        await http()
          .patch(`/api/v1/categories/${id}/preference`)
          .set("Cookie", cookies[1])
          .send({ hidden: true })
      ).status,
    ).toBe(404);
  });

  it("lets a person hide an automatic category too", async () => {
    const savingsId = await categoryIdFor(prisma, "SAVINGS");
    const res = await http()
      .patch(`/api/v1/categories/${savingsId}/preference`)
      .set("Cookie", cookies[0])
      .send({ hidden: true });
    expect(res.status).toBe(200);
    expect(res.body.hidden).toBe(true);
  });
});
