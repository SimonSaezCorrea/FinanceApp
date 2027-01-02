import { CommandBus } from "@nestjs/cqrs";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { PayDueStatementsCommand } from "../../../../src/domains/credit-statement/application/commands/pay-due-statements.command";
import { chileDay } from "../../../../src/domains/exchange-rate/domain/exchange-rate.entity";
import { BillingWorld, inDays } from "../../support/billing-world";

/** Spec 045, US1/US3/US4: a card that pays its statements itself. */
describe("Automatic statement payment (e2e)", () => {
  let world: BillingWorld;
  let card: { accountId: string; cardId: string };
  let source: string;

  const DUE_IN = 5;
  /** The job as it runs on day `n`. */
  const run = (n = DUE_IN): Promise<number> =>
    world.app.get(CommandBus).execute(new PayDueStatementsCommand(inDays(n)));
  const autoPay = (fromAccountId: string | null) =>
    world.call(
      "put",
      `/accounts/${card.accountId}/autopay`,
      fromAccountId ? { enabled: true, fromAccountId } : { enabled: false },
    );
  const setAutomatic = (statementId: string, automatic: boolean) =>
    world.call("put", `/accounts/${card.accountId}/credit-statements/${statementId}/autopay`, {
      automatic,
    });
  const billed = async (amount = "300000", dueIn = DUE_IN): Promise<string> => {
    expect((await world.expense(card, amount, inDays(-20))).status).toBe(201);
    return world.bill(card.accountId, dueIn);
  };

  beforeAll(async () => {
    world = await BillingWorld.start();
  });
  afterAll(() => world.stop());
  beforeEach(async () => {
    card = await world.card();
    source = await world.source();
  });

  it("pays everything owed on its due day, dated that day, like paying by hand", async () => {
    const id = await billed();
    expect((await autoPay(source)).status).toBe(200);
    expect((await world.statement(card.accountId, id)).autoPay).toEqual({
      status: "SCHEDULED",
      date: chileDay(inDays(DUE_IN)),
      fromAccountId: source,
      error: null,
    });

    await run(DUE_IN - 1);
    expect((await world.statement(card.accountId, id)).paidAt).toBeNull();

    await run();
    const paid = await world.statement(card.accountId, id);
    expect(paid).toMatchObject({ status: "PAID", autoPaid: true, autoPay: null });
    expect(chileDay(new Date(paid.paidAt))).toBe(chileDay(inDays(DUE_IN)));
    expect(await world.balance(source)).toBe(700000);
    expect(await world.used(card.accountId)).toBe(0);
    await world.expectSquare(card.accountId, [source]);

    // Both movements say the app recorded them; an ordinary one doesn't.
    const rows = await world.prisma.transaction.findMany({
      where: { bankAccountId: { in: [source, card.accountId] } },
    });
    for (const row of rows) {
      const dto = (await world.call("get", `/transactions/${row.id}`)).body;
      expect(dto.automaticPayment).toBe(row.description !== "Gasto");
    }

    // Late or repeated runs never pay it again.
    await run(DUE_IN + 3);
    expect(await world.balance(source)).toBe(700000);
  });

  it("records one payment when two runs and one by hand coincide", async () => {
    const id = await billed();
    await autoPay(source);
    await Promise.allSettled([
      run(),
      run(),
      world.call("post", `/accounts/${card.accountId}/credit-statements/${id}/pay`, {
        fromAccountId: source,
      }),
    ]);
    expect(await world.balance(source)).toBe(700000);
    expect((await world.statement(card.accountId, id)).autoPay).toBeNull();
    await world.expectSquare(card.accountId, [source]);
  });

  it("pays only what a prepayment left", async () => {
    await world.expense(card, "300000", inDays(-20));
    const open = await world.open(card.accountId);
    const prepaid = await world.call(
      "post",
      `/accounts/${card.accountId}/credit-statements/${open.id}/prepay`,
      { fromAccountId: source, amount: "100000" },
    );
    expect(prepaid.status).toBe(201);
    const id = await world.bill(card.accountId, DUE_IN);
    await autoPay(source);
    await run();
    expect(Number((await world.statement(card.accountId, id)).paidAmount)).toBe(200000);
    expect(await world.balance(source)).toBe(700000);
    expect(await world.used(card.accountId)).toBe(0);
  });

  it("leaves alone what was due before turning it on, and another currency", async () => {
    const overdue = await billed("300000", -3);
    await autoPay(source);
    expect((await world.statement(card.accountId, overdue)).autoPay.status).toBe("NOT_COVERED");
    await run();
    expect((await world.statement(card.accountId, overdue)).paidAt).toBeNull();

    card = await world.card();
    await world.expense(card, "20", inDays(-20), { currency: "USD" });
    await world.expense(card, "1000", inDays(-20));
    await world.bill(card.accountId, DUE_IN);
    await autoPay(source);
    await run();
    const list = (await world.call("get", `/accounts/${card.accountId}/credit-statements`)).body;
    const usd = list.find(
      (s: { currency: string; closedAt: string | null }) => s.currency === "USD" && s.closedAt,
    );
    expect(usd.paidAt).toBeNull();
    expect(usd.autoPay.status).toBe("OTHER_CURRENCY");
  });

  it("an undone payment isn't recorded again until the person puts it back", async () => {
    const id = await billed();
    await autoPay(source);
    await run();
    const undo = await world.call(
      "delete",
      `/accounts/${card.accountId}/credit-statements/${id}/payment`,
    );
    expect(undo.status).toBe(200);
    expect(await world.balance(source)).toBe(1000000);
    expect((await world.statement(card.accountId, id)).autoPay.status).toBe("EXCLUDED");

    await run(DUE_IN + 1);
    expect((await world.statement(card.accountId, id)).paidAt).toBeNull();

    expect((await setAutomatic(id, true)).status).toBe(200);
    await run(DUE_IN + 1);
    const paid = await world.statement(card.accountId, id);
    expect(paid.autoPaid).toBe(true);
    expect(chileDay(new Date(paid.paidAt))).toBe(chileDay(inDays(DUE_IN)));
    await world.expectSquare(card.accountId, [source]);
  });

  it("a payment by hand undone before turning it on stays out, and the API says so", async () => {
    const bill = await billed();
    await world.pay(card.accountId, bill, source);
    await world.call("delete", `/accounts/${card.accountId}/credit-statements/${bill}/payment`);
    // Still off: the web has to know before promising that it will pay itself.
    expect((await world.statement(card.accountId, bill)).autoPay).toBeNull();
    expect((await world.statement(card.accountId, bill)).autoPayMode).toBe("EXCLUDED");

    await autoPay(source);
    await run();
    expect((await world.statement(card.accountId, bill)).status).toBe("PENDING");
  });

  it("deleting one of its movements undoes it the same way", async () => {
    const id = await billed();
    await autoPay(source);
    await run();
    const { paidTransactionId } = await world.statement(card.accountId, id);
    expect((await world.call("delete", `/transactions/${paidTransactionId}`)).status).toBe(204);
    await run(DUE_IN + 1);
    const after = await world.statement(card.accountId, id);
    expect(after).toMatchObject({ paidAt: null, autoPaid: false });
    expect(after.autoPay.status).toBe("EXCLUDED");
  });

  it("skips one statement, changes the source and stops", async () => {
    const id = await billed();
    await autoPay(source);
    await setAutomatic(id, false);
    await run();
    expect((await world.statement(card.accountId, id)).paidAt).toBeNull();
    await setAutomatic(id, true);

    const other = await world.source({ name: "Otra" });
    await autoPay(other);
    expect((await world.statement(card.accountId, id)).autoPay.fromAccountId).toBe(other);
    await autoPay(null);
    await run();
    expect((await world.statement(card.accountId, id)).paidAt).toBeNull();
    await autoPay(other);
    await run();
    expect(await world.balance(other)).toBe(700000);
    expect(await world.balance(source)).toBe(1000000);
    expect((await setAutomatic(id, true)).body.error.code).toBe("STATEMENT_ALREADY_PAID");
  });

  it("without enough balance follows the account's rules and tries again", async () => {
    const prepaid = await world.source({
      name: "Prepago",
      type: "PREPAID",
      initialBalance: "1000",
    });
    const id = await billed();
    await autoPay(prepaid);
    await run();
    const failed = await world.statement(card.accountId, id);
    expect(failed.paidAt).toBeNull();
    expect(failed.autoPay).toMatchObject({
      status: "SCHEDULED",
      error: "PREPAID_INSUFFICIENT_BALANCE",
    });
    expect(await world.balance(prepaid)).toBe(1000);
    expect(await world.used(card.accountId)).toBe(300000);

    await world.call("post", "/transactions", {
      type: "INCOME",
      amount: "500000",
      currency: "CLP",
      occurredAt: new Date().toISOString(),
      bankAccountId: prepaid,
    });
    await run(DUE_IN + 1);
    const paid = await world.statement(card.accountId, id);
    expect(chileDay(new Date(paid.paidAt))).toBe(chileDay(inDays(DUE_IN)));
    expect(await world.balance(prepaid)).toBe(201000);

    // A checking account with no declared overdraft may go below zero: it is paid.
    card = await world.card();
    const empty = await world.source({ name: "Vacía", initialBalance: "0" });
    await billed();
    await autoPay(empty);
    await run();
    expect(await world.balance(empty)).toBe(-300000);
  });

  it("asks for another account when the source is gone or inactive", async () => {
    const id = await billed();
    await autoPay(source);
    await world.call("post", `/accounts/${source}/status`, { status: "INACTIVE" });
    await run();
    expect((await world.statement(card.accountId, id)).autoPay.error).toBe(
      "AUTOPAY_SOURCE_INACTIVE",
    );
    await world.call("delete", `/accounts/${source}`, {});
    await run();
    expect((await world.statement(card.accountId, id)).autoPay).toMatchObject({
      status: "NO_SOURCE",
      error: "AUTOPAY_SOURCE_MISSING",
    });
    const account = (await world.call("get", `/accounts/${card.accountId}`)).body;
    expect(account.autoPay.fromAccountId).toBeNull();
  });

  it("only takes the person's own account, in the same currency and not a card", async () => {
    const email = `e2e_other_${Date.now()}@test.local`;
    const mine = world.cookies;
    world.cookies = await world.register(email);
    const foreign = await world.source();
    world.cookies = mine;
    expect((await autoPay(foreign)).body.error.code).toBe("ACCOUNT_NOT_FOUND");
    await world.prisma.user.deleteMany({ where: { email } });

    const usd = await world.source({ name: "USD", currency: "USD" });
    expect((await autoPay(usd)).body.error.code).toBe("AUTOPAY_SOURCE_NOT_ALLOWED");
    const otherCard = await world.card();
    expect((await autoPay(otherCard.accountId)).body.error.code).toBe("AUTOPAY_SOURCE_NOT_ALLOWED");
    const onChecking = await world.call("put", `/accounts/${source}/autopay`, {
      enabled: true,
      fromAccountId: source,
    });
    expect(onChecking.body.error.code).toBe("AUTOPAY_NOT_ALLOWED");
  });
});
