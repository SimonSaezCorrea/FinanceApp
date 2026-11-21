# Content & UI contract (043)

## `@finance/help` (paquete de fuente)

```ts
export const HELP_SECTIONS: readonly HelpSection[]; // 13, orden de navegación
export const HELP_SCREENS: Record<HelpScreen, { section: HelpSectionId; anchor?: string }>;
export type HelpLanguage = "es" | "en";

export interface HelpPage {
  section: HelpSectionId;
  lang: HelpLanguage;
  title: string;
  description: string;
  anchors: { id: string; title: string; level: 2 | 3 }[];
  body: HelpNode; // árbol parseado (no HTML)
}

/** Todas las páginas, verificadas como conjunto. Lanza HelpContentError nombrando el archivo. */
export function buildHelpCatalog(files: { path: string; raw: string }[]): HelpPage[];

/** HTML del cuerpo. `linkHref` traduce `help:x#y`; `shot` da las URLs y medidas de una captura. */
export function renderHelpBody(
  page: HelpPage,
  opts: {
    linkHref(target: { section: HelpSectionId; anchor?: string }): string;
    shot(id: string): ShotSources; // { light: {desktop, phone}, dark: {desktop, phone}, size }
  },
): string;

export function shotSources(id: string): ShotSources; // import.meta.glob ?url + manifest
export function loadHelpPage(section, lang): Promise<HelpPage>; // app: chunk perezoso por archivo
export function helpFiles(): { path: string; raw: string }[]; // sitio: todos los .md, eager (src/files.ts)
```

Entradas: `@finance/help` (raíz) = registro (`HELP_SECTIONS`, `HELP_SCREENS`, tipos) — liviano, sin
`marked` ni capturas, lo que importan `AppLayout`/`HelpButton`. `@finance/help/render` = parser,
renderer, capturas y cargadores: la app lo importa SOLO desde código cargado con `React.lazy`/rutas
perezosas, así la carga inicial no trae `marked` ni las URLs de las capturas.

HTML de una captura (idéntico en sitio y app):

```html
<figure class="help-shot">
  <picture class="help-shot__light">
    <source media="(max-width: 639px)" srcset="…/phone-light.webp" width="…" height="…" />
    <img src="…/desktop-light.webp" width="…" height="…" alt="…" loading="lazy" decoding="async" />
  </picture>
  <picture class="help-shot__dark">…</picture>
</figure>
```

CSS (`packages/ui`, junto a `prose-fik`): `:root[data-theme="dark"] .help-shot__light, :root:not([data-theme="dark"]) .help-shot__dark { display: none }`.

## Sitio público

| Ruta                                          | Contenido                                                                                          |
| --------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `/es/ayuda/`, `/en/help/`                     | Índice agrupado (título + descripción por sección)                                                 |
| `/es/ayuda/<slug-es>/`, `/en/help/<slug-en>/` | Página: h1 = título, índice de apartados, cuerpo, "anterior / siguiente", CTA (`data-access-slot`) |

`help:` → `/<lang>/ayuda|help/<slug>/#<anchor>`. Canonical, hreflang, sitemap en pares, footer, `/llms.txt`.

## App

| Pieza                             | Comportamiento                                                                                                                    |
| --------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `/help`                           | Índice (agrupado como la nav)                                                                                                     |
| `/help/:section`                  | Página + "Ir a la sección" + anterior/siguiente; dos paneles desde `HELP_PANES_MIN_WIDTH` (720 px de la vista), si no una columna |
| `HelpButton({ screen })`          | Botón de ícono, `aria-label` "Cómo funciona <sección>", punto si `section ∉ helpSeen`; llama `openHelp(screen)`                   |
| `useHelpPanel().openHelp(screen)` | Abre `SidePanel` con la página en el ancla; no cambia la URL; al abrir marca vista                                                |
| Enlace `help:` dentro del panel   | Cambia la página del mismo panel (con "volver")                                                                                   |
| Nav                               | `nav.help` (`CircleHelp`) encima de `nav.support`: barra, rail, "Más"                                                             |
| `/support`                        | Enlace "Cómo usar mifik"                                                                                                          |
| `FirstStepsCard`                  | "Cómo funciona" por paso pendiente                                                                                                |

i18n nuevas: `nav.help`, `help.*` (títulos de UI, botones, nombres de grupo), `landing.help.*`, `landing.meta.help.*`.
