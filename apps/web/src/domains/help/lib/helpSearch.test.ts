import { describe, expect, it } from "vitest";

import type { HelpPage } from "@finance/help/render";

import { buildIndex, searchBlocks } from "./helpSearch";

const page = {
  section: "installments",
  lang: "es",
  title: "Cuotas",
  anchors: [
    { id: "purpose", title: "Para qué sirve", level: 2 },
    { id: "create", title: "Crear un plan", level: 3 },
  ],
  body: [
    {
      type: "heading",
      depth: 2,
      id: "purpose",
      text: "Para qué sirve",
      tokens: [{ type: "text", text: "Para qué sirve" }],
    },
    {
      type: "paragraph",
      text: "Sigue tus compras en cuotas",
      tokens: [{ type: "text", text: "Sigue tus compras en cuotas" }],
    },
    {
      type: "heading",
      depth: 3,
      id: "create",
      text: "Crear un plan",
      tokens: [{ type: "text", text: "Crear un plan" }],
    },
    {
      type: "paragraph",
      text: "Elige la tarjeta y el número de cuotas",
      tokens: [{ type: "text", text: "Elige la tarjeta y el número de cuotas" }],
    },
  ],
} as unknown as HelpPage;

describe("helpSearch", () => {
  const index = buildIndex([page]);

  it("files each block under the heading it sits in", () => {
    const [hit] = searchBlocks(index, "tarjeta");
    expect(hit).toMatchObject({
      section: "installments",
      anchor: "create",
      heading: "Crear un plan",
    });
  });

  it("ignores accents and case, and needs every word", () => {
    expect(searchBlocks(index, "NUMERO cuotas")).toHaveLength(1);
    expect(searchBlocks(index, "numero deudas")).toHaveLength(0);
  });
});
