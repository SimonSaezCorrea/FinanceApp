import { describe, expect, it } from "vitest";

import { sortByLabel } from "./sortCategoryOptions";

const labels = (items: { label: string }[]) => items.map((i) => i.label);

describe("sortByLabel", () => {
  it("orders alphabetically ignoring case and accents", () => {
    const sorted = sortByLabel(
      [
        { label: "Transporte" },
        { label: "ahorro" },
        { label: "Educación" },
        { label: "Entretención" },
        { label: "Árbol" },
      ],
      "es",
    );
    expect(labels(sorted)).toEqual(["ahorro", "Árbol", "Educación", "Entretención", "Transporte"]);
  });

  it("does not mutate its input", () => {
    const input = [{ label: "B" }, { label: "A" }];
    sortByLabel(input, "es");
    expect(labels(input)).toEqual(["B", "A"]);
  });

  it("sorts by the language it is given (ñ after n in Spanish)", () => {
    const sorted = sortByLabel([{ label: "Ñandú" }, { label: "Oso" }, { label: "Nube" }], "es");
    expect(labels(sorted)).toEqual(["Nube", "Ñandú", "Oso"]);
  });
});
