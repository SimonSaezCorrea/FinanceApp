import { describe, expect, it } from "vitest";

import { HelpContentError, parseHelpPage } from "../src/parse";

const FILE = "pages/installments/es.md";

function page(body: string, front = "title: Cuotas\ndescription: Cómo funcionan las cuotas.") {
  return `---\n${front}\n---\n\n${body}`;
}

const SECTIONS = `## Para qué sirve {#purpose}

Texto.

## Qué ves {#overview}

![La lista de planes](shot:installments/list)

## Cómo se hace {#how}

### Crear un plan {#create}

Mira [Movimientos](help:transactions#transfers) y [la CMF](https://www.cmfchile.cl).

## Conviene saber {#good-to-know}

Algo.

## Relacionado {#related}

- [Deudas](help:debts)
`;

describe("parseHelpPage", () => {
  it("reads the frontmatter, anchors, shots and links", () => {
    const parsed = parseHelpPage(FILE, page(SECTIONS));
    expect(parsed.section).toBe("installments");
    expect(parsed.lang).toBe("es");
    expect(parsed.title).toBe("Cuotas");
    expect(parsed.description).toBe("Cómo funcionan las cuotas.");
    expect(parsed.anchors.map((a) => [a.id, a.level, a.title])).toEqual([
      ["purpose", 2, "Para qué sirve"],
      ["overview", 2, "Qué ves"],
      ["how", 2, "Cómo se hace"],
      ["create", 3, "Crear un plan"],
      ["good-to-know", 2, "Conviene saber"],
      ["related", 2, "Relacionado"],
    ]);
    expect(parsed.shots).toEqual([{ id: "installments/list", alt: "La lista de planes" }]);
    expect(parsed.links).toEqual([
      { section: "transactions", anchor: "transfers" },
      { section: "debts" },
    ]);
  });

  it.each([
    ["no frontmatter", "## Para qué sirve {#purpose}"],
    ["empty title", page(SECTIONS, "title:\ndescription: x")],
    ["long description", page(SECTIONS, `title: x\ndescription: ${"a".repeat(161)}`)],
    ["missing section", page(SECTIONS.replace("## Conviene saber {#good-to-know}\n\nAlgo.\n", ""))],
    [
      "sections out of order",
      page(
        SECTIONS.replace("## Para qué sirve {#purpose}", "## Qué ves {#tmp}")
          .replace("## Qué ves {#overview}", "## Para qué sirve {#purpose}")
          .replace("{#tmp}", "{#overview}"),
      ),
    ],
    ["extra ## section", page(`${SECTIONS}\n## Otra {#other}\n`)],
    ["### without id", page(SECTIONS.replace("### Crear un plan {#create}", "### Crear un plan"))],
    ["repeated ### id", page(SECTIONS.replace("Algo.", "### Otra {#create}"))],
    ["h1", page(`# Título\n\n${SECTIONS}`)],
    ["image without alt", page(SECTIONS.replace("![La lista de planes]", "![]"))],
    ["image not a shot", page(SECTIONS.replace("shot:installments/list", "https://x.cl/a.png"))],
    [
      "unknown link protocol",
      page(SECTIONS.replace("https://www.cmfchile.cl", "javascript:alert(1)")),
    ],
    ["unknown help section", page(SECTIONS.replace("help:debts", "help:nope"))],
    ["raw html", page(SECTIONS.replace("Algo.", "<div>x</div>"))],
  ])("refuses %s, naming the file", (_label, raw) => {
    expect(() => parseHelpPage(FILE, raw)).toThrow(HelpContentError);
    expect(() => parseHelpPage(FILE, raw)).toThrow(FILE);
  });

  it("refuses a path that is not pages/<section>/<lang>.md", () => {
    expect(() => parseHelpPage("pages/nope/es.md", page(SECTIONS))).toThrow("pages/nope/es.md");
    expect(() => parseHelpPage("pages/debts/fr.md", page(SECTIONS))).toThrow("pages/debts/fr.md");
  });
});
