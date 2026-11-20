import { describe, expect, it } from "vitest";

import { renderSupportMessage } from "../../../../src/infra/email/templates/support-message";

const base = {
  siteUrl: "https://mifik.cl",
  contact: "contacto@mifik.cl",
  messageId: "019a0000-0000-7000-8000-0000000000aa",
  type: "BUG_REPORT" as const,
  subject: "No carga <Cuentas>",
  body: "Línea uno\nLínea dos",
  createdAt: new Date("2026-11-19T15:00:00Z"),
  sender: { name: "Ana Pérez", email: "ana@example.com" },
  technical: {
    section: "/accounts/:id",
    appVersion: "v1.5",
    browser: "Chrome · Windows",
    errorKind: "SERVER" as const,
    errorCode: "INTERNAL_ERROR",
  },
};

describe("renderSupportMessage", () => {
  it("names the type and subject in the email subject and carries the whole message", () => {
    const email = renderSupportMessage(base);
    expect(email.subject).toBe("[mifik · Reporte de error] No carga <Cuentas>");
    expect(email.text).toContain("Línea uno");
    expect(email.text).toContain("Línea dos");
    expect(email.text).toContain("Producto");
    expect(email.text).toContain("/accounts/:id");
    expect(email.text).toContain("v1.5");
    expect(email.text).toContain("Chrome · Windows");
    expect(email.text).toContain("INTERNAL_ERROR");
    expect(email.text).toContain(base.messageId);
    expect(email.text).toContain("Ana Pérez");
    expect(email.text).toContain("ana@example.com");
  });

  it("escapes what the person wrote in the HTML", () => {
    const email = renderSupportMessage(base);
    expect(email.html).toContain("No carga &lt;Cuentas&gt;");
    expect(email.html).not.toContain("<Cuentas>");
  });

  it("says when there is no technical data or no confirmed email", () => {
    const email = renderSupportMessage({
      ...base,
      type: "SUPPORT",
      technical: null,
      sender: { name: null, email: null },
    });
    expect(email.text).toContain("Ayuda");
    expect(email.text).toContain("Sin datos técnicos");
    expect(email.text).toContain("Sin correo confirmado");
  });
});
