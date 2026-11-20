import { describe, expect, it } from "vitest";

import i18n from "../../../i18n";
import {
  allAreaPaths,
  areaForSection,
  areaLabelKey,
  areaTrail,
  isValidSection,
  trailPaths,
} from "./appAreas";

describe("app areas (specs/042)", () => {
  it("every node is a valid section and has a label in both languages", () => {
    for (const path of allAreaPaths()) {
      expect(isValidSection(path), path).toBe(true);
      expect(i18n.exists(areaLabelKey(path), { lng: "es" }), `es ${path}`).toBe(true);
      expect(i18n.exists(areaLabelKey(path), { lng: "en" }), `en ${path}`).toBe(true);
    }
  });

  it("starts from the screen the person came from", () => {
    expect(areaForSection("/accounts/:id")).toBe("/accounts/detail");
    expect(areaForSection("/accounts/:id/edit")).toBe("/accounts/detail/edit");
    expect(areaForSection("/exchange-rates")).toBe("/exchange-rates");
    expect(areaForSection("/profile/security")).toBe("/profile/security");
    expect(areaForSection("/")).toBe("/dashboard");
    expect(areaForSection("/something/else")).toBe("/other");
    // A section that is already a node stays as it is.
    expect(areaForSection("/accounts/detail/billing/pay")).toBe("/accounts/detail/billing/pay");
  });

  it("walks a path to its nodes", () => {
    expect(areaTrail("/accounts/detail/billing")?.map((a) => a.key)).toEqual([
      "accounts",
      "detail",
      "billing",
    ]);
    expect(areaTrail("/accounts/nope")).toBeNull();
    expect(trailPaths("/accounts/detail")).toEqual(["/accounts", "/accounts/detail"]);
  });
});
