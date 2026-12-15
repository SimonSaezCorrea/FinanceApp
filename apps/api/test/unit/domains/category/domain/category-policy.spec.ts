import { describe, expect, it } from "vitest";

import { assertSelectableCategory } from "../../../../../src/domains/category/domain/category-policy";
import type { CategoryRef } from "../../../../../src/domains/category/domain/ports/category-lookup.port";
import { fakeCategoryLookup } from "../../../support/fake-ports";

function lookupWith(category: CategoryRef | null) {
  return fakeCategoryLookup({ findById: async () => category });
}

const expense: CategoryRef = { id: "c1", code: "SUPERMARKET", kind: "EXPENSE", isSystem: false };
const income: CategoryRef = { id: "c2", code: "SALARY", kind: "INCOME", isSystem: false };
const both: CategoryRef = { id: "c3", code: "OTHER", kind: "BOTH", isSystem: false };
const system: CategoryRef = { id: "c4", code: "SAVINGS", kind: "BOTH", isSystem: true };

describe("assertSelectableCategory", () => {
  it("passes when no category was sent", async () => {
    await expect(
      assertSelectableCategory(lookupWith(null), "u1", undefined, "EXPENSE"),
    ).resolves.toBe(undefined);
    await expect(assertSelectableCategory(lookupWith(null), "u1", null, "EXPENSE")).resolves.toBe(
      undefined,
    );
  });

  it("rejects an id that names no catalogue row", async () => {
    await expect(
      assertSelectableCategory(lookupWith(null), "u1", "x", "EXPENSE"),
    ).rejects.toMatchObject({
      code: "CATEGORY_NOT_FOUND",
      field: "categoryId",
    });
  });

  it("accepts a category of the movement's own type, or one that fits both", async () => {
    await expect(
      assertSelectableCategory(lookupWith(expense), "u1", "c1", "EXPENSE"),
    ).resolves.toBe(undefined);
    await expect(assertSelectableCategory(lookupWith(both), "u1", "c3", "INCOME")).resolves.toBe(
      undefined,
    );
  });

  it("rejects a category of the other type", async () => {
    await expect(
      assertSelectableCategory(lookupWith(income), "u1", "c2", "EXPENSE"),
    ).rejects.toMatchObject({ code: "CATEGORY_NOT_ALLOWED" });
  });

  it("accepts an automatic category like any other, even with no type (a transfer)", async () => {
    await expect(
      assertSelectableCategory(lookupWith(system), "u1", "c4", "EXPENSE"),
    ).resolves.toBeUndefined();
    await expect(assertSelectableCategory(lookupWith(system), "u1", "c4")).resolves.toBeUndefined();
  });
});
