import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { BillingWorld, inDays } from "../../support/billing-world";

interface Question {
  statementId: string;
  kind: string;
  settled: string;
  foreign: boolean;
  currentTotal: string;
  newTotal: string;
  blocked: string | null;
}

/** Spec 045, US2: a movement that belongs to a statement already closed. */
describe("Correcting a closed statement (e2e)", () => {
  let world: BillingWorld;
  let card: { accountId: string; cardId: string };
  let source: string;

  const INSIDE = -15;

  beforeAll(async () => {
    world = await BillingWorld.start();
  });
  afterAll(() => world.stop());
  beforeEach(async () => {
    card = await world.card();
    source = await world.source();
  });

  const questionsOf = (res: {
    status: number;
    body: { error?: { code: string; details?: unknown } };
  }) => {
    expect(res.status).toBe(409);
    expect(res.body.error!.code).toBe("STATEMENT_ANSWER_REQUIRED");
    return (res.body.error!.details as { questions: Question[] }).questions;
  };
  const yes = (questions: Question[]) => ({
    statementAnswers: questions.map((q) => ({
      statementId: q.statementId,
      include: true,
      expectedTotal: q.newTotal,
    })),
  });
  const no = (questions: Question[]) => ({
    statementAnswers: questions.map((q) => ({
      statementId: q.statementId,
      include: false,
      expectedTotal: q.newTotal,
    })),
  });
  const sync = async (statementId: string) => {
    const res = await world.call(
      "post",
      `/accounts/${card.accountId}/credit-statements/${statementId}/sync`,
    );
    expect(res.status).toBe(201);
    return res.body;
  };
  /** A 300.000 statement (200.000 + 100.000), paid in full unless told otherwise. */
  const paidStatement = async (amount?: string) => {
    const big = (await world.expense(card, "200000", inDays(-20))).body.id as string;
    const small = (await world.expense(card, "100000", inDays(-18))).body.id as string;
    const id = await world.bill(card.accountId, 5);
    await world.pay(card.accountId, id, source, amount);
    return { id, big, small };
  };

  describe("creating", () => {
    it("asks, and saves nothing until it is answered", async () => {
      const { id } = await paidStatement();
      const res = await world.expense(card, "20000", inDays(INSIDE));
      expect(questionsOf(res)).toEqual([
        expect.objectContaining({
          statementId: id,
          kind: "JOIN",
          settled: "FULL",
          foreign: false,
          currentTotal: "300000.0000",
          newTotal: "320000.0000",
          blocked: null,
        }),
      ]);
      expect(await world.balance(source)).toBe(700000);
      await world.expectSquare(card.accountId, [source]);
    });

    it("the bank charged it: total, payment, both movements and the source follow", async () => {
      const { id } = await paidStatement();
      const asked = questionsOf(await world.expense(card, "20000", inDays(INSIDE)));
      const saved = await world.expense(card, "20000", inDays(INSIDE), yes(asked));
      expect(saved.status).toBe(201);
      const paid = await world.statement(card.accountId, id);
      expect(paid).toMatchObject({
        status: "PAID",
        amount: "320000.0000",
        paidAmount: "320000.0000",
      });
      expect(await world.balance(source)).toBe(680000);
      expect(await world.used(card.accountId)).toBe(0);
      await world.expectSquare(card.accountId, [source]);
      // Undoing takes back the corrected payment, and syncing finds nothing to change.
      await sync(id);
      expect(await world.balance(source)).toBe(680000);
      await world.call("delete", `/accounts/${card.accountId}/credit-statements/${id}/payment`);
      expect(await world.balance(source)).toBe(1000000);
      expect(await world.used(card.accountId)).toBe(320000);
    });

    it("goes in the next one, and no sync of either statement moves it", async () => {
      const { id } = await paidStatement();
      const asked = questionsOf(await world.expense(card, "20000", inDays(INSIDE)));
      const saved = await world.expense(card, "20000", inDays(INSIDE), no(asked));
      expect(saved.status).toBe(201);
      expect(await world.used(card.accountId)).toBe(20000);
      expect((await world.open(card.accountId)).amount).toBe("20000.0000");

      expect((await sync(id)).amount).toBe("300000.0000");
      expect(await world.balance(source)).toBe(700000);

      // The one that received it is billed, paid and synced: it still holds it.
      await world.expense(card, "5000", inDays(-5));
      const next = await world.bill(card.accountId, 6, -9, -2);
      expect((await world.statement(card.accountId, next)).amount).toBe("25000.0000");
      await world.pay(card.accountId, next, source);
      await sync(next);
      await sync(id);
      expect((await world.statement(card.accountId, next)).paidAmount).toBe("25000.0000");
      expect(await world.balance(source)).toBe(675000);
      await world.expectSquare(card.accountId, [source]);
    });

    it("a statement closed but unpaid only grows", async () => {
      await world.expense(card, "100000", inDays(-20));
      const id = await world.bill(card.accountId, 5);
      const asked = questionsOf(await world.expense(card, "20000", inDays(INSIDE)));
      expect(asked[0]).toMatchObject({ settled: "UNPAID", newTotal: "120000.0000" });
      await world.expense(card, "20000", inDays(INSIDE), yes(asked));
      expect((await world.statement(card.accountId, id)).remainingAmount).toBe("120000.0000");
      expect(await world.used(card.accountId)).toBe(120000);
      await world.expectSquare(card.accountId, [source]);
    });

    it("paid for less: the payment stays and the difference goes to the next one", async () => {
      const { id } = await paidStatement("250000");
      const asked = questionsOf(await world.expense(card, "20000", inDays(INSIDE)));
      expect(asked[0]).toMatchObject({ settled: "SHORT", blocked: null });
      await world.expense(card, "20000", inDays(INSIDE), yes(asked));
      expect(await world.statement(card.accountId, id)).toMatchObject({
        amount: "320000.0000",
        paidAmount: "250000.0000",
      });
      expect((await world.open(card.accountId)).carriedOverAmount).toBe("70000.0000");
      expect(await world.balance(source)).toBe(750000);
      expect(await world.used(card.accountId)).toBe(70000);
      await world.expectSquare(card.accountId, [source]);

      // Once the next one is paid too, rewriting this one would rewrite that payment.
      const next = await world.bill(card.accountId, 6, -9, -2);
      await world.pay(card.accountId, next, source);
      const late = questionsOf(await world.expense(card, "1000", inDays(INSIDE)));
      expect(late[0]!.blocked).toBe("PAYMENT_CARRY_OVER_SETTLED");
      const refused = await world.expense(card, "1000", inDays(INSIDE), yes(late));
      expect(refused.body.error.code).toBe("PAYMENT_CARRY_OVER_SETTLED");
      await world.expectSquare(card.accountId, [source]);
    });

    it("imported as paid: the total follows and no payment is invented", async () => {
      const { id } = await paidStatement();
      const s = await world.prisma.creditStatement.findUniqueOrThrow({ where: { id } });
      await world.prisma.creditStatement.update({
        where: { id },
        data: { paidFromAccountId: null, paidTransactionId: null, settlementTransactionId: null },
      });
      await world.prisma.transaction.deleteMany({
        where: { id: { in: [s.paidTransactionId!, s.settlementTransactionId!] } },
      });
      const asked = questionsOf(await world.expense(card, "20000", inDays(INSIDE)));
      expect(asked[0]!.settled).toBe("IMPORTED");
      await world.expense(card, "20000", inDays(INSIDE), yes(asked));
      expect((await world.statement(card.accountId, id)).amount).toBe("320000.0000");
      expect(await world.balance(source)).toBe(700000);
      expect(await world.used(card.accountId)).toBe(20000);
    });

    it("doesn't need free credit: it was already paid", async () => {
      card = await world.card("300000");
      await paidStatement();
      await world.expense(card, "290000", inDays(-1));
      const asked = questionsOf(await world.expense(card, "20000", inDays(INSIDE)));
      const next = await world.expense(card, "20000", inDays(INSIDE), no(asked));
      expect(next.body.error.code).toBe("CARD_LIMIT_EXCEEDED");
      expect((await world.expense(card, "20000", inDays(INSIDE), yes(asked))).status).toBe(201);
      expect(await world.used(card.accountId)).toBe(290000);
      await world.expectSquare(card.accountId, [source]);
    });

    it("a source that can't cover it refuses the whole thing", async () => {
      source = await world.source({ type: "PREPAID", initialBalance: "310000" });
      const { id } = await paidStatement();
      const asked = questionsOf(await world.expense(card, "20000", inDays(INSIDE)));
      const res = await world.expense(card, "20000", inDays(INSIDE), yes(asked));
      expect(res.body.error.code).toBe("PREPAID_INSUFFICIENT_BALANCE");
      expect((await world.statement(card.accountId, id)).amount).toBe("300000.0000");
      await world.expectSquare(card.accountId, [source]);
    });

    it("a stale answer changes nothing, and two at once can't both apply it", async () => {
      await paidStatement();
      const asked = questionsOf(await world.expense(card, "20000", inDays(INSIDE)));
      const both = await Promise.all([
        world.expense(card, "20000", inDays(INSIDE), yes(asked)),
        world.expense(card, "20000", inDays(INSIDE), yes(asked)),
      ]);
      expect(both.map((r) => r.status).sort()).toEqual([201, 409]);
      expect(both.find((r) => r.status === 409)!.body.error.code).toBe("STATEMENT_CHANGED");
      expect(await world.balance(source)).toBe(680000);
      await world.expectSquare(card.accountId, [source]);
    });

    it("a forgotten refund lowers the payment", async () => {
      const { id } = await paidStatement();
      const refund = { type: "INCOME", cardId: undefined };
      const asked = questionsOf(await world.expense(card, "30000", inDays(INSIDE), refund));
      await world.expense(card, "30000", inDays(INSIDE), { ...refund, ...yes(asked) });
      expect((await world.statement(card.accountId, id)).paidAmount).toBe("270000.0000");
      expect(await world.balance(source)).toBe(730000);
      await world.expectSquare(card.accountId, [source]);
    });

    it("in another currency the settlement follows and the pesos don't", async () => {
      await world.expense(card, "20", inDays(-20), { currency: "USD" });
      await world.expense(card, "1000", inDays(-20));
      await world.bill(card.accountId, 5);
      const list = (await world.call("get", `/accounts/${card.accountId}/credit-statements`)).body;
      const usd = list.find((s: { currency: string; closedAt: string }) => {
        return s.currency === "USD" && s.closedAt;
      });
      await world.call("post", `/accounts/${card.accountId}/credit-statements/${usd.id}/pay`, {
        fromAccountId: source,
        chargedAmount: "19000",
      });
      const asked = questionsOf(
        await world.expense(card, "5", inDays(INSIDE), { currency: "USD" }),
      );
      expect(asked[0]).toMatchObject({ foreign: true, newTotal: "25.0000" });
      await world.expense(card, "5", inDays(INSIDE), { currency: "USD", ...yes(asked) });
      expect((await world.statement(card.accountId, usd.id)).paidAmount).toBe("25.0000");
      expect(await world.balance(source)).toBe(981000);
      expect(await world.used(card.accountId)).toBe(1000);
    });
  });

  describe("editing and deleting", () => {
    it("changing the amount corrects the payment, and saying no changes nothing", async () => {
      const { id, small } = await paidStatement();
      const edit = { amount: "130000" };
      const asked = questionsOf(await world.call("patch", `/transactions/${small}`, edit));
      expect(asked).toEqual([
        expect.objectContaining({ statementId: id, kind: "CHANGE", newTotal: "330000.0000" }),
      ]);
      questionsOf(await world.call("patch", `/transactions/${small}`, { ...edit, ...no(asked) }));
      expect(await world.balance(source)).toBe(700000);

      const body = { ...edit, ...yes(asked) };
      expect((await world.call("patch", `/transactions/${small}`, body)).status).toBe(200);
      // The same request again finds nothing left to do.
      expect((await world.call("patch", `/transactions/${small}`, body)).status).toBe(200);
      expect((await world.statement(card.accountId, id)).paidAmount).toBe("330000.0000");
      expect(await world.balance(source)).toBe(670000);
      expect(await world.used(card.accountId)).toBe(0);
      await world.expectSquare(card.accountId, [source]);
    });

    it("the description never asks", async () => {
      const { small } = await paidStatement();
      const at = (await world.call("get", `/transactions/${small}`)).body.occurredAt;
      const res = await world.call("patch", `/transactions/${small}`, {
        description: "Supermercado",
        amount: "100000",
        occurredAt: at,
      });
      expect(res.status).toBe(200);
      await world.expectSquare(card.accountId, [source]);
    });

    it("deleting one corrects the payment; the last one can't go without undoing it", async () => {
      const { id, big, small } = await paidStatement();
      const asked = questionsOf(await world.call("delete", `/transactions/${small}`));
      const gone = await world.call("delete", `/transactions/${small}`, yes(asked));
      expect(gone.status).toBe(204);
      expect((await world.statement(card.accountId, id)).paidAmount).toBe("200000.0000");
      expect(await world.balance(source)).toBe(800000);
      await world.expectSquare(card.accountId, [source]);

      const last = questionsOf(await world.call("delete", `/transactions/${big}`));
      expect(last[0]!.blocked).toBe("STATEMENT_CORRECTION_TOO_LOW");
      const refused = await world.call("delete", `/transactions/${big}`, yes(last));
      expect(refused.body.error.code).toBe("STATEMENT_CORRECTION_TOO_LOW");
      await world.expectSquare(card.accountId, [source]);
    });

    it("moving it out of a paid statement, and into another closed one, asks for each", async () => {
      const { id, small } = await paidStatement();
      // Out, to the open period.
      const out = { occurredAt: inDays(-2).toISOString() };
      const asked = questionsOf(await world.call("patch", `/transactions/${small}`, out));
      expect(asked).toHaveLength(1);
      await world.call("patch", `/transactions/${small}`, { ...out, ...yes(asked) });
      expect((await world.statement(card.accountId, id)).paidAmount).toBe("200000.0000");
      expect(await world.balance(source)).toBe(800000);
      expect(await world.used(card.accountId)).toBe(100000);
      await world.expectSquare(card.accountId, [source]);

      // That one is billed and paid too; now it goes back in time.
      const next = await world.bill(card.accountId, 6, -9, -1);
      await world.pay(card.accountId, next, source);
      const back = { occurredAt: inDays(INSIDE).toISOString() };
      const both = questionsOf(await world.call("patch", `/transactions/${small}`, back));
      expect(both.map((q) => q.kind).sort()).toEqual(["CHANGE", "JOIN"]);
      // The statement it leaves would be paid for nothing.
      expect(both.find((q) => q.kind === "CHANGE")!.blocked).toBe("STATEMENT_CORRECTION_TOO_LOW");
      await world.expectSquare(card.accountId, [source]);
    });

    it("paid for less: deleting below what was paid is refused", async () => {
      const { small, big } = await paidStatement("250000");
      const asked = questionsOf(await world.call("delete", `/transactions/${big}`));
      expect(asked[0]!.blocked).toBe("STATEMENT_CORRECTION_TOO_LOW");
      const edit = { amount: "60000" };
      const less = questionsOf(await world.call("patch", `/transactions/${small}`, edit));
      await world.call("patch", `/transactions/${small}`, { ...edit, ...yes(less) });
      expect((await world.open(card.accountId)).carriedOverAmount).toBe("10000.0000");
      expect(await world.used(card.accountId)).toBe(10000);
      await world.expectSquare(card.accountId, [source]);
    });

    it("an issuer's charge is editable and gives its credit back when deleted", async () => {
      const charge = { cardId: undefined, financeCharge: true };
      const id = (await world.expense(card, "9000", inDays(-1), charge)).body.id;
      expect((await world.call("patch", `/transactions/${id}`, { amount: "8000" })).status).toBe(
        200,
      );
      expect(await world.used(card.accountId)).toBe(8000);
      await world.call("delete", `/transactions/${id}`);
      expect(await world.used(card.accountId)).toBe(0);
    });
  });

  it("importing asks once per statement and corrects each one once", async () => {
    const { id } = await paidStatement();
    const rows = [
      { type: "EXPENSE", amount: "10000", occurredAt: inDays(INSIDE).toISOString() },
      { type: "EXPENSE", amount: "15000", occurredAt: inDays(INSIDE + 1).toISOString() },
      { type: "EXPENSE", amount: "4000", occurredAt: inDays(-1).toISOString() },
    ];
    const body = { bankAccountId: card.accountId, rows };
    const asked = questionsOf(await world.call("post", "/import/transactions", body));
    expect(asked).toHaveLength(1);
    expect(asked[0]!.newTotal).toBe("325000.0000");
    const res = await world.call("post", "/import/transactions", { ...body, ...yes(asked) });
    expect(res.status).toBe(201);
    expect((await world.statement(card.accountId, id)).paidAmount).toBe("325000.0000");
    expect(await world.balance(source)).toBe(675000);
    expect(await world.used(card.accountId)).toBe(4000);
    await world.expectSquare(card.accountId, [source]);

    const again = questionsOf(await world.call("post", "/import/transactions", body));
    await world.call("post", "/import/transactions", { ...body, ...no(again) });
    expect(await world.used(card.accountId)).toBe(33000);
    await sync(id);
    expect(await world.balance(source)).toBe(675000);
    await world.expectSquare(card.accountId, [source]);
  });
});
