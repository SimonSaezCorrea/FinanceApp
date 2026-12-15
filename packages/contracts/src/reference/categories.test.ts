import { describe, expect, it } from "vitest";

import en from "../../../i18n/src/en.json";
import es from "../../../i18n/src/es.json";
import {
  CATALOGUE_CATEGORY_NAMES,
  createCategorySchema,
  normalizeCategoryName,
  updateCategorySchema,
} from "./index";

describe("custom categories contract", () => {
  it("normalizes case, accents and spaces", () => {
    expect(normalizeCategoryName("  Educación   Física ")).toBe("educacion fisica");
  });

  it("keeps the catalogue names list in step with the i18n catalogs", () => {
    const expected = new Set(
      [...Object.values(es.categories), ...Object.values(en.categories)].map(normalizeCategoryName),
    );
    expect(new Set(CATALOGUE_CATEGORY_NAMES)).toEqual(expected);
  });

  it("trims the name and rejects empty, long or unknown-icon input", () => {
    expect(
      createCategorySchema.parse({ name: "  Mascota ", icon: "paw-print", kind: "EXPENSE" }).name,
    ).toBe("Mascota");
    expect(
      createCategorySchema.safeParse({ name: "  ", icon: "paw-print", kind: "EXPENSE" }).success,
    ).toBe(false);
    expect(
      createCategorySchema.safeParse({ name: "x".repeat(31), icon: "paw-print", kind: "EXPENSE" })
        .success,
    ).toBe(false);
    expect(
      createCategorySchema.safeParse({ name: "a", icon: "nope", kind: "EXPENSE" }).success,
    ).toBe(false);
  });

  it("update accepts a partial and refuses unknown keys", () => {
    expect(updateCategorySchema.safeParse({ kind: "BOTH" }).success).toBe(true);
    expect(updateCategorySchema.safeParse({ color: "x" }).success).toBe(false);
  });
});
