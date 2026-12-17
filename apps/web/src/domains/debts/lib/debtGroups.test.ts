import { describe, expect, it } from "vitest";

import { makeDebt } from "../testing/debtFixture";
import { groupDebts } from "./debtGroups";

const NOW = new Date("2026-12-17T12:00:00.000Z");

describe("groupDebts", () => {
  it("folds the open debts of one person into one group with their total", () => {
    const items = groupDebts(
      [
        makeDebt({ id: "a", principal: "15000.0000", title: "Transferencia" }),
        makeDebt({ id: "b", principal: "10000.0000", title: "Deuda" }),
        makeDebt({ id: "c", principal: "7400.0000", title: "Pago a celeste" }),
      ],
      NOW,
    );

    expect(items).toHaveLength(1);
    const item = items[0]!;
    expect(item.kind).toBe("group");
    if (item.kind !== "group") return;
    expect(item.group.debts.map((d) => d.id)).toEqual(["a", "b", "c"]);
    expect(item.group.total).toBe("32400.0000");
    expect(item.group.nextDueAt).toBeNull();
    expect(item.group.overdue).toBe(false);
  });

  it("leaves a person with a single open debt as a plain row", () => {
    const items = groupDebts(
      [makeDebt({ id: "a" }), makeDebt({ id: "b", counterparty: "Ximena" })],
      NOW,
    );
    expect(items.map((i) => i.kind)).toEqual(["debt", "debt"]);
  });

  it("ignores case, accents and surrounding spaces in the name", () => {
    const items = groupDebts(
      [
        makeDebt({ id: "a", counterparty: "Matías Rojas" }),
        makeDebt({ id: "b", counterparty: "  matias rojas " }),
      ],
      NOW,
    );
    expect(items).toHaveLength(1);
    expect(items[0]!.kind).toBe("group");
  });

  it("keeps the same person apart by direction and by currency", () => {
    const items = groupDebts(
      [
        makeDebt({ id: "a" }),
        makeDebt({ id: "b", direction: "YOU_OWE" }),
        makeDebt({ id: "c", currency: "USD" }),
      ],
      NOW,
    );
    expect(items.map((i) => i.kind)).toEqual(["debt", "debt", "debt"]);
  });

  it("never folds a settled or closed debt into a group", () => {
    const items = groupDebts(
      [
        makeDebt({ id: "a" }),
        makeDebt({ id: "b", settledAt: "2026-02-01T00:00:00.000Z" }),
        makeDebt({ id: "c", writtenOffAt: "2026-03-01T00:00:00.000Z" }),
        makeDebt({ id: "d" }),
      ],
      NOW,
    );
    expect(items.map((i) => i.kind)).toEqual(["group", "debt", "debt"]);
    const group = items[0]!;
    if (group.kind !== "group") throw new Error("expected a group");
    expect(group.group.debts.map((d) => d.id)).toEqual(["a", "d"]);
  });

  it("puts the group where its first member was and reports its most urgent date", () => {
    const items = groupDebts(
      [
        makeDebt({ id: "x", counterparty: "Camila Soto" }),
        makeDebt({ id: "a", dueAt: "2026-12-30T00:00:00.000Z" }),
        makeDebt({ id: "y", counterparty: "Ximena" }),
        makeDebt({ id: "b", dueAt: "2026-12-14T00:00:00.000Z" }),
      ],
      NOW,
    );
    expect(items.map((i) => (i.kind === "debt" ? i.debt.id : i.group.counterparty))).toEqual([
      "x",
      "Carpe Diem",
      "y",
    ]);
    const group = items[1]!;
    if (group.kind !== "group") throw new Error("expected a group");
    expect(group.group.nextDueAt).toBe("2026-12-14T00:00:00.000Z");
    expect(group.group.overdue).toBe(true);
  });
});
