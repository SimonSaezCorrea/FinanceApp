import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

const SRC = join(dirname(fileURLToPath(import.meta.url)), "../src");

describe("the light entry (@finance/help)", () => {
  it("never imports the parser, renderer, screenshots or loaders", () => {
    for (const file of ["index.ts", "sections.ts"]) {
      const source = readFileSync(join(SRC, file), "utf8");
      expect(source).not.toMatch(/from "marked"|\.\/(parse|render|shots|lazy|files|catalog)"/);
    }
  });
});
