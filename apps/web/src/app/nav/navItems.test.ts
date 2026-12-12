import { describe, expect, it } from "vitest";

import { GROUPS, IMPORT, PALETTE_DESTINATIONS, PINNABLE, TEMPLATES } from "./navItems";

describe("sidebar sections", () => {
  it("lists Importar and Plantillas in the sidebar groups, not only in the 'Nuevo' menu", () => {
    const settings = GROUPS.find((g) => g.key === "nav.groups.settings");
    expect(settings?.items).toContain(IMPORT);
    expect(settings?.items).toContain(TEMPLATES);
    expect(PINNABLE).toContain(IMPORT);
    expect(PINNABLE).toContain(TEMPLATES);
  });

  it("offers every palette destination once", () => {
    const targets = PALETTE_DESTINATIONS.map((i) => i.to);
    expect(new Set(targets).size).toBe(targets.length);
  });
});
