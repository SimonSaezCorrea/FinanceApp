import { randomUUID } from "node:crypto";

import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import cookieParser from "cookie-parser";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { AppModule } from "../../../../src/app.module";
import { AllExceptionsFilter } from "../../../../src/infra/http/all-exceptions.filter";
import { PrismaService } from "../../../../src/infra/prisma/prisma.service";
import { randomValidRut } from "../../support/rut";

/** E2E (spec 043): the usage-guide sections the person opened are kept on the account. */
describe("Help seen HTTP (e2e)", () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const email = `e2e_help_seen_${randomUUID()}@test.local`;
  let cookies: string[] = [];

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix("api/v1");
    app.use(cookieParser());
    app.useGlobalFilters(new AllExceptionsFilter());
    await app.init();
    prisma = app.get(PrismaService);
    const res = await request(app.getHttpServer()).post("/api/v1/auth/register").send({
      email,
      password: "Sup3rSecret!",
      name: "Help Seen E2E",
      sensitiveDataConsent: true,
      birthDate: "1990-01-01",
      identifierValue: randomValidRut(),
    });
    cookies = res.get("Set-Cookie") ?? [];
  });

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { email } });
    await app.close();
  });

  const mark = (body: object) =>
    request(app.getHttpServer())
      .post("/api/v1/auth/me/help/seen")
      .set("Cookie", cookies)
      .send(body);

  it("marks a section once and /me returns it", async () => {
    const before = await request(app.getHttpServer()).get("/api/v1/auth/me").set("Cookie", cookies);
    expect(before.body.helpSeen).toEqual([]);

    expect((await mark({ section: "installments" })).status).toBe(204);
    expect((await mark({ section: "installments" })).status).toBe(204);

    const after = await request(app.getHttpServer()).get("/api/v1/auth/me").set("Cookie", cookies);
    expect(after.body.helpSeen).toEqual(["installments"]);
  });

  it("refuses an unknown section and an extra key", async () => {
    const unknown = await mark({ section: "nope" });
    expect(unknown.status).toBe(400);
    expect(unknown.body.error.code).toBe("VALIDATION_FAILED");
    expect(unknown.body.error.field).toBe("section");

    const extra = await mark({ section: "debts", other: 1 });
    expect(extra.status).toBe(400);
    expect(extra.body.error.code).toBe("VALIDATION_FAILED");
  });

  it("needs a session", async () => {
    const res = await request(app.getHttpServer())
      .post("/api/v1/auth/me/help/seen")
      .send({ section: "debts" });
    expect(res.status).toBe(401);
  });
});
