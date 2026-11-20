import { describe, expect, it } from "vitest";

import {
  SUPPORT_BODY_MAX,
  SUPPORT_SUBJECT_MAX,
  createSupportMessageSchema,
  messageClass,
} from "./index";

const valid = {
  type: "BUG_REPORT",
  subject: "No carga Cuentas",
  body: "Al abrir Cuentas aparece un error.",
  technical: {
    section: "/accounts/:id",
    appVersion: "v1.5",
    error: { kind: "SERVER", code: "INTERNAL_ERROR" },
  },
};

describe("support contract", () => {
  it("classes: error, change and advice are PRODUCT; support and other are HELP", () => {
    expect(messageClass("BUG_REPORT")).toBe("PRODUCT");
    expect(messageClass("CHANGE_REQUEST")).toBe("PRODUCT");
    expect(messageClass("ADVICE")).toBe("PRODUCT");
    expect(messageClass("SUPPORT")).toBe("HELP");
    expect(messageClass("OTHER")).toBe("HELP");
  });

  it("accepts a well-formed message, with or without technical data", () => {
    expect(createSupportMessageSchema.safeParse(valid).success).toBe(true);
    expect(createSupportMessageSchema.safeParse({ ...valid, technical: null }).success).toBe(true);
    expect(
      createSupportMessageSchema.safeParse({
        ...valid,
        technical: { section: "/", appVersion: null },
      }).success,
    ).toBe(true);
  });

  it.each([
    ["a query", "/accounts?id=1"],
    ["a hash", "/accounts#x"],
    ["upper case", "/Accounts"],
    ["a raw uuid", "/accounts/019a0000-0000-7000-8000-000000000001"],
    ["no leading slash", "accounts"],
    ["digits that could be an amount", "/transactions/45252"],
  ])("refuses a section with %s", (_label, section) => {
    expect(
      createSupportMessageSchema.safeParse({ ...valid, technical: { ...valid.technical, section } })
        .success,
    ).toBe(false);
  });

  it.each(["1.5", "v1", "v1.5.2", "latest"])("refuses app version %s", (appVersion) => {
    expect(
      createSupportMessageSchema.safeParse({
        ...valid,
        technical: { ...valid.technical, appVersion },
      }).success,
    ).toBe(false);
  });

  it.each(["internal_error", "1ABC", "A".repeat(65), "CODE 1"])("refuses error code %s", (code) => {
    expect(
      createSupportMessageSchema.safeParse({
        ...valid,
        technical: { ...valid.technical, error: { kind: "SERVER", code } },
      }).success,
    ).toBe(false);
  });

  it("refuses extra keys anywhere", () => {
    expect(createSupportMessageSchema.safeParse({ ...valid, amount: "1000" }).success).toBe(false);
    expect(
      createSupportMessageSchema.safeParse({
        ...valid,
        technical: { ...valid.technical, browser: "Chrome" },
      }).success,
    ).toBe(false);
  });

  it("requires subject and body, trimmed, within their maximum", () => {
    expect(createSupportMessageSchema.safeParse({ ...valid, subject: "   " }).success).toBe(false);
    expect(createSupportMessageSchema.safeParse({ ...valid, body: "" }).success).toBe(false);
    expect(
      createSupportMessageSchema.safeParse({
        ...valid,
        subject: "a".repeat(SUPPORT_SUBJECT_MAX + 1),
      }).success,
    ).toBe(false);
    expect(
      createSupportMessageSchema.safeParse({ ...valid, body: "a".repeat(SUPPORT_BODY_MAX + 1) })
        .success,
    ).toBe(false);
    const parsed = createSupportMessageSchema.parse({ ...valid, subject: "  Hola  " });
    expect(parsed.subject).toBe("Hola");
  });
});
