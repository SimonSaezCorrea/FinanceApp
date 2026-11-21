import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { buildHelpCatalog, type ShotIndex } from "../src/catalog";
import { HELP_LANGUAGES, HELP_SECTIONS, HELP_SCREENS } from "../src/sections";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? walk(join(dir, entry.name)) : [join(dir, entry.name)],
  );
}

function realFiles() {
  const files = walk(join(ROOT, "pages"))
    .filter((p) => p.endsWith(".md"))
    .map((p) => ({ path: relative(ROOT, p).replaceAll("\\", "/"), raw: readFileSync(p, "utf8") }));
  const shots: ShotIndex = {
    files: walk(join(ROOT, "shots"))
      .filter((p) => p.endsWith(".webp"))
      .map((p) => relative(ROOT, p).replaceAll("\\", "/")),
    manifest: JSON.parse(readFileSync(join(ROOT, "shots/manifest.json"), "utf8")),
  };
  return { files, shots };
}

function body(extra = "", shot = "") {
  return `## Para qué sirve {#purpose}

Texto.

## Qué ves {#overview}

${shot}

## Cómo se hace {#how}

### Paso {#step}

${extra}

## Conviene saber {#good-to-know}

Algo.

## Relacionado {#related}

Nada.
`;
}

/** A complete set of minimal pages, with the anchors HELP_SCREENS names. */
function memoryFiles(override: Record<string, string | null> = {}) {
  const files: { path: string; raw: string }[] = [];
  for (const section of HELP_SECTIONS) {
    const anchors = Object.values(HELP_SCREENS)
      .filter((s) => s.section === section.id && "anchor" in s)
      .map((s) => (s as { anchor: string }).anchor);
    const extra = [...new Set(anchors)].map((a) => `### ${a} {#${a}}\n\nx.`).join("\n\n");
    for (const lang of HELP_LANGUAGES) {
      const path = `pages/${section.id}/${lang}.md`;
      const shot = section.id === "debts" ? "![Lista](shot:debts/list)" : "";
      const raw =
        override[path] ?? `---\ntitle: ${section.id}\ndescription: d\n---\n\n${body(extra, shot)}`;
      if (override[path] === null) continue;
      files.push({ path, raw });
    }
  }
  return files;
}

const FULL_SHOTS: ShotIndex = {
  files: ["desktop-light", "desktop-dark", "phone-light", "phone-dark"].map(
    (v) => `shots/debts/list/${v}.webp`,
  ),
  manifest: {
    "debts/list": {
      desktop: { width: 1280, height: 800 },
      phone: { width: 780, height: 1688 },
    },
  },
};

describe("buildHelpCatalog — the real content (FR-021)", () => {
  it("has every page in both languages, with every shot and link resolved", () => {
    const { files, shots } = realFiles();
    const pages = buildHelpCatalog(files, shots);
    expect(pages).toHaveLength(HELP_SECTIONS.length * HELP_LANGUAGES.length);
  });

  it("uses each public-site slug once per language", () => {
    for (const lang of HELP_LANGUAGES) {
      const slugs = HELP_SECTIONS.map((s) => s.slug[lang]);
      expect(new Set(slugs).size).toBe(slugs.length);
    }
  });
});

describe("buildHelpCatalog — incomplete content stops it, naming the file", () => {
  it("accepts a complete in-memory set", () => {
    expect(buildHelpCatalog(memoryFiles(), FULL_SHOTS)).toHaveLength(26);
  });

  it("refuses a missing translation", () => {
    expect(() => buildHelpCatalog(memoryFiles({ "pages/debts/en.md": null }), FULL_SHOTS)).toThrow(
      "pages/debts/en.md",
    );
  });

  it("refuses a missing screenshot variant", () => {
    const shots = {
      ...FULL_SHOTS,
      files: FULL_SHOTS.files.filter((f) => !f.includes("phone-dark")),
    };
    expect(() => buildHelpCatalog(memoryFiles(), shots)).toThrow(
      "shots/debts/list/phone-dark.webp",
    );
  });

  it("refuses a screenshot without its manifest entry", () => {
    expect(() => buildHelpCatalog(memoryFiles(), { ...FULL_SHOTS, manifest: {} })).toThrow(
      "shots/manifest.json",
    );
  });

  it("refuses an empty alt text", () => {
    const files = memoryFiles();
    const raw = files.find((f) => f.path === "pages/debts/es.md")!.raw.replace("![Lista]", "![]");
    expect(() => buildHelpCatalog(memoryFiles({ "pages/debts/es.md": raw }), FULL_SHOTS)).toThrow(
      "pages/debts/es.md",
    );
  });

  it("refuses different ### anchors between languages", () => {
    const raw = memoryFiles()
      .find((f) => f.path === "pages/savings/en.md")!
      .raw.replace("{#step}", "{#other}");
    expect(() => buildHelpCatalog(memoryFiles({ "pages/savings/en.md": raw }), FULL_SHOTS)).toThrow(
      "pages/savings/en.md",
    );
  });

  it("refuses a help: link to a missing anchor", () => {
    const raw = memoryFiles()
      .find((f) => f.path === "pages/savings/es.md")!
      .raw.replace("Algo.", "[x](help:debts#nope)");
    expect(() => buildHelpCatalog(memoryFiles({ "pages/savings/es.md": raw }), FULL_SHOTS)).toThrow(
      "pages/savings/es.md",
    );
  });

  it("refuses a screen anchor missing from its page", () => {
    const raw = memoryFiles()
      .find((f) => f.path === "pages/accounts/es.md")!
      .raw.replace("{#billing}", "{#facturas}");
    expect(() =>
      buildHelpCatalog(memoryFiles({ "pages/accounts/es.md": raw }), FULL_SHOTS),
    ).toThrow("pages/accounts/es.md");
  });

  it("refuses an orphan screenshot", () => {
    const shots: ShotIndex = {
      files: [...FULL_SHOTS.files, "shots/debts/old/desktop-light.webp"],
      manifest: FULL_SHOTS.manifest,
    };
    expect(() => buildHelpCatalog(memoryFiles(), shots)).toThrow("shots/debts/old");
  });
});
