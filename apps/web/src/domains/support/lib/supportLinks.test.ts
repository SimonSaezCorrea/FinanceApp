import { describe, expect, it } from "vitest";

import { support } from "@finance/contracts";

import { prefillFromParams, reportErrorHref, sectionOf } from "./supportLinks";

describe("sectionOf", () => {
  it("drops query and hash and replaces every id with :id", () => {
    expect(sectionOf("/accounts/019a0000-0000-7000-8000-0000000000aa?tab=billing#x")).toBe(
      "/accounts/:id",
    );
    expect(sectionOf("/profile/security")).toBe("/profile/security");
    expect(sectionOf("/")).toBe("/");
  });

  it("anything that isn't a plain word (digits, odd characters) becomes :id", () => {
    expect(sectionOf("/transactions/45252")).toBe("/transactions/:id");
    expect(sectionOf("/Accounts/A1B2")).toBe("/accounts/:id");
  });

  it("always passes the contract's rule", () => {
    for (const path of ["/", "/accounts/x1/edit", "/whats-new", "/a/b/c/d/e"]) {
      expect(support.SUPPORT_SECTION_PATTERN.test(sectionOf(path))).toBe(true);
    }
  });
});

describe("report links", () => {
  it("builds a link that opens a bug report with the section and code", () => {
    const href = reportErrorHref({ kind: "SERVER", code: "INTERNAL_ERROR" }, "/accounts/abc-1");
    expect(href.startsWith("/support?")).toBe(true);
    const prefill = prefillFromParams(new URL(href, "https://app.mifik.cl").searchParams);
    expect(prefill).toEqual({
      type: "BUG_REPORT",
      error: { kind: "SERVER", code: "INTERNAL_ERROR" },
      section: "/accounts/:id",
    });
  });

  it("ignores values that don't pass the contract's rules", () => {
    const params = new URLSearchParams(
      "nuevo=1&tipo=BUG_REPORT&origen=SERVER&codigo=bad code&seccion=/x?y",
    );
    expect(prefillFromParams(params)).toEqual({ type: "BUG_REPORT", error: { kind: "SERVER" } });
    expect(prefillFromParams(new URLSearchParams("tipo=HACK"))).toBeNull();
    expect(prefillFromParams(new URLSearchParams(""))).toBeNull();
  });
});
