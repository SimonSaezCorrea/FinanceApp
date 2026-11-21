# Implementation Plan: Guía de uso de mifik

**Branch**: `dev` | **Date**: 2026-11-20 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/043-usage-guide/spec.md`

## Summary

Una guía de uso con una página por cada una de las 13 secciones de la app, escrita una sola vez en Markdown (es/en) dentro de un paquete de fuente nuevo **`@finance/help`** (mismo patrón que `@finance/release-notes`), con capturas reales en 4 variantes (escritorio/teléfono × claro/oscuro) generadas por un script de Playwright contra la app local con datos demo. Un solo parser + renderer (`marked`) produce el mismo HTML para el sitio (`/es/ayuda/`, `/en/help/`, Astro estático) y para la app (`/help`, panel lateral abierto por un "?" en cada pantalla, enlaces desde los primeros pasos). La variante de captura se elige con `<picture>` + CSS sobre `html[data-theme]`, sin JS. Único cambio de backend: `User.helpSeenSections` + `POST /auth/me/help/seen` para la marca de "guía no vista". Un test del paquete verifica que el contenido esté completo antes de publicar. Ver [research.md](./research.md) R1–R10.

## Technical Context

**Language/Version**: TypeScript 6, Node 22

**Primary Dependencies**: existentes — Astro 7 (landing), Vite + React 19 (web), NestJS 11 + Prisma 7 (api), `marked` (pasa a usarlo también el landing vía `@finance/help`). Nuevas, solo desarrollo en `@finance/help`: **`playwright`** (navegador para capturas) y **`sharp`** (PNG → WebP).

**Storage**: PostgreSQL — una columna `text[]` en `user`. Contenido e imágenes como archivos del repo.

**Testing**: Vitest (paquete, web, landing build test), integración + e2e del API contra Postgres desechable.

**Target Platform**: navegadores (sitio estático en Cloudflare Pages, SPA), API en EC2.

**Project Type**: monorepo web (api + web + landing + packages).

**Performance Goals**: sitio sin JS nuevo en la página; app: guía en chunk perezoso, cero bytes de la guía en la carga inicial salvo el registro (~1 KB) — el paquete tiene dos entradas: `@finance/help` (registro, liviano) y `@finance/help/render` (parser, `marked`, capturas), esta última importada solo desde `React.lazy`; una sola variante de captura descargada por figura, `loading="lazy"`; WebP escritorio ≤ ~150 KB.

**Constraints**: mismo HTML en sitio y app; CSP sin cambios (`img-src 'self'`); el script nunca contra producción; capturas sin datos reales.

**Scale/Scope**: 13 secciones × 2 idiomas = 26 páginas por superficie; ~3 capturas por página × 4 variantes ≈ 150–160 archivos de imagen; ~15 pantallas secundarias con "?" anclado.

## Constitution Check

_GATE: Must pass before Phase 0 research. Re-check after Phase 1 design._

| Principio                              | Cumplimiento                                                                                                                                                   |
| -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| I. Money Precision                     | No aplica (no hay cálculo de dinero).                                                                                                                          |
| II. Per-User Isolation                 | `POST /auth/me/help/seen` usa el `userId` del JWT; el UPDATE filtra por `id = userId`. Sin FK en el cuerpo.                                                    |
| III. i18n Parity                       | Todas las cadenas de UI nuevas en es/en de su catálogo (`packages/i18n`, `apps/landing/src/i18n`); las páginas en ambos idiomas las exige el test del paquete. |
| IV. Test-First                         | Tests primero para parser/catálogo, endpoint y `HelpButton`/panel.                                                                                             |
| V. SDD & Living Memory                 | Esta spec; constitución + CLAUDE.md se actualizan al cerrar.                                                                                                   |
| VI. DDD + CQRS, una tabla = un dominio | Columna en `user`, dentro del dominio `user`: `MarkHelpSeenCommand`/Handler + método angosto `UserRepositoryPort.addHelpSeen`. Ningún dominio nuevo.           |
| VII. Idempotencia                      | Ver gate.                                                                                                                                                      |
| VIII. Identificadores                  | Sin entidad nueva; los ids de sección son claves de negocio de un enum, no PK.                                                                                 |
| Boundaries                             | `packages/help` → `packages/contracts` (permitido); apps → packages. `check:boundaries` sin reglas nuevas.                                                     |

**Data gates (always applicable — see Principles II, VII and VIII):**

- [x] Toda entidad nueva declara formato de identificador conforme al principio de Identificadores. — No hay entidad nueva (columna en `user`).
- [x] Todo endpoint de escritura nuevo declara cuál de las tres formas de idempotencia satisface. — `POST /auth/me/help/seen`: forma (a), estado absoluto con UPDATE condicional atómico.
- [x] Toda FK aceptada desde el cuerpo de un request declara dónde se verifica su ownership. — El cuerpo no trae FK (solo un id de sección de un enum global).

Re-check post-diseño: sin cambios, sin violaciones.

## Project Structure

### Documentation (this feature)

```text
specs/043-usage-guide/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── api.md
│   └── content-and-ui.md
├── checklists/requirements.md
└── tasks.md
```

### Source Code (repository root)

```text
packages/help/                       # NUEVO @finance/help (source-only)
├── package.json  tsconfig.json  eslint.config.mjs  vitest.config.ts
├── pages/<section>/{es,en}.md        # 13 × 2
├── shots/<section>/<name>/{desktop,phone}-{light,dark}.webp
├── shots/manifest.json
├── shots.config.mjs                  # qué capturar y cómo
├── scripts/capture.mjs               # pnpm help:shots
├── src/{index,sections}.ts           # entrada "@finance/help" (registro)
├── src/{render-entry,parse,render,shots,lazy,catalog,files}.ts   # entrada "@finance/help/render"
└── test/{parse,catalog,render}.test.ts

packages/contracts/src/
├── help-sections.ts                  # NUEVO, entrada sin zod
└── auth/…                            # markHelpSeenRequestSchema, currentUser.helpSeen
packages/ui/src/styles/help.css       # NUEVO, .help-shot + importado por ambas apps
packages/i18n/src/{es,en}.json        # nav.help, help.*

apps/api/
├── prisma/schema.prisma + migrations/<ts>_help_seen_sections/
└── src/domains/user/
    ├── application/commands/mark-help-seen.{command,handler}.ts
    ├── domain/ports/user.repository.port.ts        # addHelpSeen
    ├── infrastructure/prisma-user.repository.ts
    └── presentation/auth.controller.ts             # POST me/help/seen; /me devuelve helpSeen
apps/api/test/{unit,integration,e2e}/domains/user/help-seen*

apps/web/src/
├── domains/help/
│   ├── routes/{HelpRoute,HelpIndex,HelpPageView}.tsx
│   ├── components/{HelpButton,HelpPanel,HelpArticle}.tsx
│   ├── hooks/{useHelpPanel,useHelpSeen}.ts
│   └── lib/helpLinks.ts
├── app/{router.tsx,AppLayout.tsx}                  # rutas, provider, ítem de nav
├── shared/ui/page-header.tsx                       # prop help
├── domains/*/routes/*                              # "?" en las 13 + secundarias
├── domains/accounts/components/FirstStepsCard.tsx  # "Cómo funciona"
└── domains/support/routes/SupportRoute.tsx         # enlace

apps/landing/
├── src/lib/language.ts                             # help en LOCALIZED_SLUGS
├── src/pages/[lang]/[help]/{index,[section]}.astro
├── src/domains/help/{lib,components}/…
├── src/domains/landing/components/Footer.astro
├── src/domains/llms/lib/build.ts
├── astro.config.mjs                                # helpSitemapPairs
└── test/build.test.ts
```

**Structure Decision**: monorepo existente. El contenido es un paquete nuevo porque lo leen dos apps y trae su propio script y verificación, igual que `@finance/release-notes`. Lo demás son cambios en dominios existentes (`user` en el API, rutas/layout en la web, páginas en el landing).

## Phases (para tasks)

1. **Base** — paquete `@finance/help` (registro, parser, renderer, catálogo, tests), `help-sections` en contracts, CSS de capturas, i18n de UI.
2. **US5 verificación** — test de catálogo completo (falla mientras falte contenido: se escribe primero y guía el resto).
3. **US1 "?" + panel** — `HelpPanelProvider`, `HelpButton`, `PageHeader.help`, botones en 13 pantallas + secundarias; API `help/seen` + marca.
4. **US2 pantalla "Cómo usar mifik"** — rutas, nav, enlace desde Ayuda y sugerencias.
5. **US3 sitio** — páginas Astro, slugs, sitemap, footer, llms.txt, build test.
6. **US4 primeros pasos** — enlaces.
7. **Contenido** — 26 páginas + `shots.config.mjs` + script de capturas + generar capturas; revisión del dueño.
8. **Cierre** — quickstart, constitución, CLAUDE.md, registro de Novedades.

## Complexity Tracking

| Decisión                                           | Por qué                                                     | Alternativa más simple descartada                      |
| -------------------------------------------------- | ----------------------------------------------------------- | ------------------------------------------------------ |
| Dos devDependencies nuevas (`playwright`, `sharp`) | ~600 imágenes en 4 variantes, reproducibles (clarify Q1–Q2) | Capturas a mano: descartado por el dueño en clarify Q2 |
| Columna nueva en `user` + endpoint                 | La marca se guarda en la cuenta (clarify Q5)                | `localStorage`: descartado en clarify Q5               |
