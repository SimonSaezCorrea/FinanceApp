/**
 * Spec 043 — the public-site slug of each usage-guide section, per language. Plain JavaScript so
 * the site's `astro.config.mjs` (which runs before Vite) can build the sitemap's language pairs
 * from it; `src/sections.ts` reads the same table.
 */
export const HELP_SLUGS = {
  dashboard: { es: "panel", en: "dashboard" },
  accounts: { es: "cuentas", en: "accounts" },
  transactions: { es: "movimientos", en: "transactions" },
  import: { es: "importar", en: "import" },
  installments: { es: "cuotas", en: "installments" },
  debts: { es: "deudas", en: "debts" },
  recurring: { es: "gastos-fijos", en: "fixed-expenses" },
  savings: { es: "ahorros", en: "savings" },
  "exchange-rates": { es: "tipos-de-cambio", en: "exchange-rates" },
  "custom-fields": { es: "columnas-propias", en: "custom-columns" },
  templates: { es: "plantillas", en: "templates" },
  profile: { es: "perfil", en: "profile" },
  support: { es: "ayuda-y-sugerencias", en: "help-and-feedback" },
};

/** The section of the guide on the public site, per language (`/es/ayuda/`, `/en/help/`). */
export const HELP_INDEX_SLUG = { es: "ayuda", en: "help" };

/** The sitemap's language pairs: the index and every section page. */
export function helpSitemapPairs() {
  return [
    { es: `/es/${HELP_INDEX_SLUG.es}/`, en: `/en/${HELP_INDEX_SLUG.en}/` },
    ...Object.values(HELP_SLUGS).map((slug) => ({
      es: `/es/${HELP_INDEX_SLUG.es}/${slug.es}/`,
      en: `/en/${HELP_INDEX_SLUG.en}/${slug.en}/`,
    })),
  ];
}
