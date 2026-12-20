// @vitest-environment jsdom
import { describe, expect, it } from "vitest";

import { parseHelpPage } from "../src/parse";
import { renderHelpBody, type ShotSources } from "../src/render";

const RAW = `---
title: Cuotas
description: Cómo funcionan las cuotas.
---

## Para qué sirve {#purpose}

Texto con **negrita**.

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

function fakeShot(id: string): ShotSources {
  return {
    light: { desktop: `/s/${id}/desktop-light.webp`, phone: `/s/${id}/phone-light.webp` },
    dark: { desktop: `/s/${id}/desktop-dark.webp`, phone: `/s/${id}/phone-dark.webp` },
    size: { desktop: { width: 1280, height: 800 }, phone: { width: 780, height: 1688 } },
  };
}

const page = parseHelpPage("pages/installments/es.md", RAW);

describe("renderHelpBody", () => {
  const html = renderHelpBody(page, {
    linkHref: (t) => `/help/${t.section}${t.anchor ? `#${t.anchor}` : ""}`,
    shot: fakeShot,
  });

  it("gives every heading its id", () => {
    expect(html).toContain('<h2 id="purpose">Para qué sirve</h2>');
    expect(html).toContain('<h3 id="create">Crear un plan</h3>');
  });

  it("renders a shot as a figure with a light and a dark picture", () => {
    const doc = new DOMParser().parseFromString(html, "text/html");
    const figure = doc.querySelector("figure.help-shot");
    expect(figure).not.toBeNull();
    expect(figure!.parentElement!.tagName).not.toBe("P");
    expect(figure!.querySelector("figcaption")).not.toBeNull();
    const pictures = figure!.querySelectorAll("picture");
    expect([...pictures].map((p) => p.className)).toEqual(["help-shot__light", "help-shot__dark"]);
    const source = pictures[0]!.querySelector("source")!;
    expect(source.getAttribute("media")).toBe("(max-width: 639px)");
    expect(source.getAttribute("srcset")).toBe("/s/installments/list/phone-light.webp");
    const img = pictures[1]!.querySelector("img")!;
    expect(img.getAttribute("src")).toBe("/s/installments/list/desktop-dark.webp");
    expect(img.getAttribute("alt")).toBe("La lista de planes");
    expect(img.getAttribute("loading")).toBe("lazy");
    expect(img.getAttribute("decoding")).toBe("async");
    expect(img.getAttribute("width")).toBe("1280");
    expect(img.getAttribute("height")).toBe("800");
  });

  it("sends help: links through linkHref and keeps external links", () => {
    expect(html).toContain('href="/help/transactions#transfers"');
    expect(html).toContain('href="/help/debts"');
    expect(html).toContain('href="https://www.cmfchile.cl"');
  });

  it("differs between two surfaces only in the help: hrefs (SC-003)", () => {
    const site = renderHelpBody(page, {
      linkHref: (t) => `/es/ayuda/${t.section}/${t.anchor ? `#${t.anchor}` : ""}`,
      shot: fakeShot,
    });
    const strip = (s: string) => s.replace(/href="[^"]*"(?= data-help-link)/g, 'href=""');
    expect(site).not.toBe(html);
    expect(strip(site)).toBe(strip(html));
  });
});
