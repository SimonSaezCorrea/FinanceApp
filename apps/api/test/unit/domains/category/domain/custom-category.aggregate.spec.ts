import { describe, expect, it } from "vitest";

import { CustomCategory } from "../../../../../src/domains/category/domain/custom-category.aggregate";

describe("CustomCategory", () => {
  it("normalizes the name into its key", () => {
    const plan = CustomCategory.planCreation("u1", {
      name: "Gimnasio  Casa",
      icon: "dumbbell",
      kind: "EXPENSE",
    });
    expect(plan.nameKey).toBe("gimnasio casa");
    expect(plan.userId).toBe("u1");
  });

  it.each(["Supermercado", "supermercado", "EDUCACIÓN", "educacion", "Groceries", "salary"])(
    "refuses the catalogue name %s, in Spanish or English, ignoring case and accents",
    (name) => {
      expect(() => CustomCategory.keyFor(name)).toThrowError(/CATEGORY_NAME_TAKEN/);
    },
  );

  it("accepts a name the catalogue does not have", () => {
    expect(CustomCategory.keyFor("Pet Care")).toBe("pet care");
  });

  it("kindFits: a type only fits when no row of the other type uses it", () => {
    expect(CustomCategory.kindFits("BOTH", { expense: 2, income: 3 })).toBe(true);
    expect(CustomCategory.kindFits("EXPENSE", { expense: 2, income: 0 })).toBe(true);
    expect(CustomCategory.kindFits("EXPENSE", { expense: 2, income: 1 })).toBe(false);
    expect(CustomCategory.kindFits("INCOME", { expense: 1, income: 0 })).toBe(false);
  });
});
