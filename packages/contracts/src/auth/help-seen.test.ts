import { describe, expect, it } from "vitest";

import { markHelpSeenRequestSchema } from "./index";

describe("markHelpSeenRequestSchema (spec 043)", () => {
  it("accepts a known section", () => {
    expect(markHelpSeenRequestSchema.parse({ section: "installments" })).toEqual({
      section: "installments",
    });
  });

  it("refuses an unknown section and any extra key", () => {
    expect(markHelpSeenRequestSchema.safeParse({ section: "nope" }).success).toBe(false);
    expect(markHelpSeenRequestSchema.safeParse({ section: "debts", other: true }).success).toBe(
      false,
    );
    expect(markHelpSeenRequestSchema.safeParse({}).success).toBe(false);
  });
});
