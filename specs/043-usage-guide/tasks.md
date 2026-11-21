# Tasks: Guía de uso de mifik

**Input**: Design documents from `/specs/043-usage-guide/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/, quickstart.md

**Tests**: incluidos — la constitución exige Test-First (Principio IV). Cada test se escribe y se ve fallar antes de su implementación.

**Organization**: por historia de usuario. El contenido (páginas + capturas) es una fase compartida (Phase 3) porque lo consumen US1, US2 y US3 por igual.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: paralelizable (otro archivo, sin dependencia pendiente)
- **[Story]**: US1–US5 de spec.md

---

## Phase 1: Setup

- [x] T001 Crear el paquete `packages/help` (`@finance/help`, source-only, `"type": "module"`, `main: ./src/index.ts`, `exports`: `"."` → `./src/index.ts` (registro liviano, sin `marked` ni capturas) y `"./render"` → `./src/render-entry.ts`; no agregar `playwright`/`sharp` a `onlyBuiltDependencies`: Chromium se instala solo con `pnpm --filter @finance/help exec playwright install chromium`, documentado en un comentario de `scripts/capture.mjs`): `package.json` con dependencia `marked` (misma versión que `apps/web/package.json`) y devDependencies `@finance/config`, `@finance/contracts`, `playwright`, `sharp`, `vitest`, `typescript`, `eslint` + `@typescript-eslint/*`, `vite`, `@types/node`; scripts `test`, `typecheck`, `lint`, `shots` (`node scripts/capture.mjs`); `tsconfig.json`, `eslint.config.mjs`, `vitest.config.ts` copiados del patrón de `packages/release-notes/`; carpetas `pages/`, `shots/` (con `manifest.json` = `{}`), `src/`, `test/`, `scripts/`
- [x] T002 Agregar el script raíz `"help:shots": "pnpm --filter @finance/help shots"` en `package.json`; agregar `@finance/help: workspace:*` como dependencia de `apps/web/package.json` y `apps/landing/package.json`; `pnpm install`
- [x] T003 [P] Crear `packages/contracts/src/help-sections.ts` (sin zod): `HELP_SECTION_IDS = ["dashboard","accounts","transactions","import","installments","debts","recurring","savings","exchange-rates","custom-fields","templates","profile","support"] as const`, `type HelpSectionId`, `isHelpSectionId(v)`; exponerlo como entrada `@finance/contracts/help-sections` en `packages/contracts/package.json` (`exports`, igual que `auth-rules`) y en su build
- [x] T004 [P] Agregar a `packages/i18n/src/es.json` y `en.json`: `nav.help` ("Cómo usar mifik" / "How to use mifik"), `help.title`, `help.button` ("Cómo funciona {{section}}" / "How {{section}} works"), `help.unseen`, `help.goToSection`, `help.previous`, `help.next`, `help.back`, `help.contents`, `help.close`, `help.loadError`, `help.groups.*` (mismos grupos que `nav.groups` + `account`), `help.sections.<id>` (13 nombres), `help.firstSteps.howItWorks` ("Cómo funciona"), `support.helpLink`; paridad es/en

---

## Phase 2: Foundational (paquete, contrato, CSS, API)

**⚠️ Bloquea todas las historias.**

### Tests primero

- [x] T005 [P] Test `packages/help/test/parse.test.ts`: frontmatter `title`/`description` (≤160), los cinco `##` con ids `purpose`/`overview`/`how`/`good-to-know`/`related` en orden (error si falta, sobra o cambia el orden), `###` con `{#id}` obligatorio y único, `![alt](shot:a/b)` con alt no vacío, `[x](help:sección#ancla)`, error en imágenes/protocolos no permitidos — cada error es `HelpContentError` con el nombre del archivo
- [x] T006 [P] Test `packages/help/test/render.test.ts`: `renderHelpBody` produce `<figure class="help-shot">` con dos `<picture>` (`help-shot__light`/`__dark`), `<source media="(max-width: 639px)">` de teléfono, `<img loading="lazy" decoding="async" width height alt>` de escritorio; `help:` usa `linkHref`; `##`/`###` llevan su `id`; con dos `linkHref` distintos el HTML es idéntico salvo esos `href` (SC-003)
- [x] T007 [P] Test `packages/help/test/catalog.test.ts` (verificación FR-021, US5): sobre los archivos reales de `pages/` y `shots/`: existe `pages/<id>/{es,en}.md` para los 13 ids; mismos ids de `###` en es y en; cada `shot:` tiene sus 4 `.webp` y su entrada en `shots/manifest.json`; cada `help:` y cada entrada de `HELP_SCREENS` apuntan a sección/ancla existente en ambos idiomas; no hay carpetas de página ni de captura huérfanas; slugs de `HELP_SECTIONS` únicos por idioma. Además, casos negativos sobre archivos en memoria (falta `en.md`, falta `phone-dark.webp`, alt vacío) que deben lanzar nombrando el archivo

### Implementación

- [x] T008 Implementar `packages/help/src/sections.ts`: `HELP_SECTIONS` (13, en orden de navegación, cada uno `{ id, group, appPath, slug: { es, en } }` — slugs es: `panel`, `cuentas`, `movimientos`, `importar`, `cuotas`, `deudas`, `gastos-fijos`, `ahorros`, `tipos-de-cambio`, `columnas-propias`, `plantillas`, `perfil`, `ayuda-y-sugerencias`; en: `dashboard`, `accounts`, `transactions`, `import`, `installments`, `debts`, `fixed-expenses`, `savings`, `exchange-rates`, `custom-columns`, `templates`, `profile`, `help-and-feedback`), importando ids de `@finance/contracts/help-sections`; `HELP_SCREENS` con las 13 pantallas principales + secundarias (`accounts.detail`, `accounts.detail.movements`, `accounts.detail.billing`, `accounts.detail.cards`, `accounts.edit`, `custom-fields.detail`, `profile.personal`, `profile.security`, `profile.preferences`, `profile.privacy`, `dashboard.wallet`) → `{ section, anchor? }`; `type HelpScreen`; helpers `sectionOf(screen)`, `sectionBySlug(lang, slug)`, `neighbours(id)`
- [x] T009 Implementar `packages/help/src/parse.ts` (tokenizer de `marked` + validación de R2) → `HelpPage` según `contracts/content-and-ui.md`; T005 en verde
- [x] T010 Implementar `packages/help/src/shots.ts` (`import.meta.glob("../shots/**/*.webp", { eager: true, query: "?url", import: "default" })` + `shots/manifest.json` → `shotSources(id)`) y `packages/help/src/render.ts` (`renderHelpBody`, renderer de `marked` con hooks para `shot:`, `help:` e ids); T006 en verde
- [x] T011 Implementar `packages/help/src/catalog.ts` (`buildHelpCatalog(files)`: parsea, valida el conjunto según T007, ordena por `HELP_SECTIONS`), `src/lazy.ts` (`loadHelpPage(section, lang)` con `import.meta.glob("../pages/*/*.md", { query: "?raw", import: "default" })`, un chunk por archivo), `src/files.ts` (`helpFiles()`: los mismos `.md` con `eager: true`, para el sitio), `src/index.ts` (solo `sections.ts` y tipos) y `src/render-entry.ts` (parser, renderer, capturas, catálogo, `loadHelpPage`, `helpFiles`); un test verifica que `src/index.ts` no importe `marked`, `shots`, `render` ni `lazy`; `src/vite-env.d.ts` para los tipos de glob. T007 pasa en sus casos negativos (los positivos esperan al contenido, Phase 3)
- [x] T012 [P] Crear `packages/ui/src/styles/help.css` (`.help-shot`: margen, borde `border-border`, radio, `img { width:100%; height:auto }`; `:root[data-theme="dark"] .help-shot__light, :root:not([data-theme="dark"]) .help-shot__dark { display:none }`) e importarlo junto a `prose.css` en `apps/web/src/styles/index.css` y en el CSS global del landing
- [x] T013 [P] Agregar `markHelpSeenRequestSchema` (`{ section: z.enum(HELP_SECTION_IDS) }.strict()`) y `helpSeen: z.array(z.string()).optional()` en `currentUserSchema` de `packages/contracts/src/auth/`; test en `packages/contracts` que rechace una sección desconocida y una clave extra
- [x] T014 Agregar `helpSeenSections String[] @default([])` al modelo `User` en `apps/api/prisma/schema.prisma` y generar la migración con `pnpm db:migrate` (nombre `help_seen_sections`) en `apps/api/prisma/migrations/<timestamp>_help_seen_sections/migration.sql` (expand only)

**Checkpoint**: el paquete parsea, renderiza y verifica; contrato y esquema listos.

---

## Phase 3: Contenido y capturas (compartido por US1–US3)

**Goal**: las 26 páginas y sus capturas existen y pasan T007.

- [x] T015 Implementar `packages/help/scripts/capture.mjs` (R8): lee `shots.config.mjs`; se niega si `HELP_SHOTS_URL` (default `http://localhost:5173`) o `HELP_SHOTS_API` (default `http://localhost:3001`) no son `localhost`/`127.0.0.1`; inicia sesión con `POST /api/v1/auth/login` (`identifierValue: "123456785"`, `password: "demo1234"`, sobreescribibles por env) en un `browserContext`; por variante (`desktop` 1280×800 @1x, `phone` 390×844 @2x; `light`/`dark`) hace `PATCH /api/v1/auth/me/preferences { theme, hideBalances: false }`, fija `localStorage` del tema, `reducedMotion: "reduce"`, `page.clock.setFixedTime(config.fixedTime)`, navega, ejecuta `steps`, espera `ready`, captura (`clip` opcional por selector) y convierte con `sharp` a WebP q80 en `shots/<id>/<variant>.webp`; actualiza `shots/manifest.json` (ancho/alto por `desktop`/`phone`, orden estable de claves, escrito como lo dejaría Prettier: 2 espacios y salto de línea final, para que `format:check` no lo marque); filtra por argumento de sección; al terminar restaura el tema original de la cuenta; falla nombrando id + variante si `ready` no aparece en 15 s
- [x] T016 Crear `packages/help/shots.config.mjs` con `fixedTime` (fecha fija dentro de los datos del seed) y la lista vacía `shots: []` documentada (`{ id, path, ready, steps?, clip?, phone?: { path?, steps?, clip? } }`), que T017–T029 completan
- [x] T017 [P] Escribir `packages/help/pages/dashboard/{es,en}.md` (Panel: requiere atención, patrimonio neto y su gráfico, el mes, próximos pagos, cartera con `### Cartera {#wallet}`, primeros pasos) y declarar sus capturas en `shots.config.mjs`
- [x] T018 [P] Escribir `packages/help/pages/accounts/{es,en}.md` (tipos de cuenta, crear una cuenta, tarjetas y tarjeta principal, cupo, `### Facturación de la tarjeta de crédito {#billing}`, `{#movements}`, `{#cards}`, `{#edit}`, efectivo que siempre existe, compra con crédito no baja el saldo) y sus capturas
- [x] T019 [P] Escribir `packages/help/pages/transactions/{es,en}.md` (registrar gasto/ingreso, traspaso `{#transfers}`, prepagar, adjuntos, filtros, selección y suma, columnas propias en la tabla, movimientos de solo lectura) y sus capturas
- [x] T020 [P] Escribir `packages/help/pages/import/{es,en}.md` (cartola del banco, plantilla mifik vacía/con datos, agregar vs reemplazar todo, modo de saldo) y sus capturas
- [x] T021 [P] Escribir `packages/help/pages/installments/{es,en}.md` (plan con y sin tarjeta de crédito, pagar una cuota, arrastre, facturadas por la tarjeta, eliminar un plan) y sus capturas
- [x] T022 [P] Escribir `packages/help/pages/debts/{es,en}.md` (me deben / debo, en cuotas, registrar un pago de cualquier monto, deshacer, cerrar sin pago) y sus capturas
- [x] T023 [P] Escribir `packages/help/pages/recurring/{es,en}.md` (Gastos fijos: crear, pausar, fecha de término, vincular un movimiento) y sus capturas
- [x] T024 [P] Escribir `packages/help/pages/savings/{es,en}.md` (meta, aporte que mueve dinero, ritmo, cerrar con destino, reabrir) y sus capturas
- [x] T025 [P] Escribir `packages/help/pages/exchange-rates/{es,en}.md` (dólar observado y UF, dato arrastrado, sugerencias editables al pagar en otra moneda) y sus capturas
- [x] T026 [P] Escribir `packages/help/pages/custom-fields/{es,en}.md` (crear columna, tipos, alcance, valor por defecto, marcar en bloque, `{#detail}`) y sus capturas
- [x] T027 [P] Escribir `packages/help/pages/templates/{es,en}.md` (plantillas de movimientos: crear y usar) y sus capturas — leer antes `apps/web/src/domains/movement-templates/` para describir solo lo que existe
- [x] T028 [P] Escribir `packages/help/pages/profile/{es,en}.md` (`{#personal}`, `{#security}` con contraseña/llave de acceso/dos pasos/sesiones, `{#preferences}` monedas, ocultar saldos, tema, `{#privacy}` descargar mis datos, eliminar cuenta) y sus capturas
- [x] T029 [P] Escribir `packages/help/pages/support/{es,en}.md` (escribir al equipo, tipos de mensaje, datos técnicos, límite diario, borrar un mensaje) y sus capturas
- [x] T030 Con `pnpm dev` y la base sembrada, correr `pnpm help:shots`; revisar a mano cada imagen (sin datos reales, SC-004; encuadre correcto); correrlo de nuevo y comprobar `git status` sin cambios en `packages/help/shots/` (FR-004b); `pnpm --filter @finance/help test` en verde (T007 completo)

**Checkpoint**: contenido completo y verificado.

---

## Phase 4: User Story 1 — "?" en cada sección (Priority: P1) 🎯 MVP

**Goal**: el "?" abre a un costado la guía de la pantalla, anclada, con marca de no vista guardada en la cuenta.

**Independent Test**: en cada una de las 13 secciones y en las secundarias, "?" abre la página/ancla correcta en el idioma de la app; al cerrar, la pantalla queda igual; el punto desaparece y no vuelve tras recargar.

### Tests

- [x] T031 [P] [US1] Unit `apps/api/test/unit/domains/user/application/mark-help-seen.handler.spec.ts`: llama `addHelpSeen(userId, section)` con el usuario del comando, nunca guarda el agregado completo
- [x] T032 [P] [US1] Integration `apps/api/test/integration/domains/user/infrastructure/help-seen.integration.spec.ts`: `addHelpSeen` agrega una vez; repetir no duplica; dos llamadas concurrentes con secciones distintas dejan ambas; otro usuario intacto
- [x] T033 [P] [US1] E2E `apps/api/test/e2e/domains/user/help-seen.http.spec.ts`: 204, repetir 204, `GET /auth/me` devuelve `helpSeen` con la sección una vez; sección desconocida → 400 `VALIDATION_FAILED` con `field: "section"`; clave extra → 400 `VALIDATION_FAILED`; sin cookie → 401
- [x] T034 [P] [US1] Test web `apps/web/src/domains/help/components/HelpButton.test.tsx`: nombre accesible "Cómo funciona Cuotas"; punto visible si la sección no está en `helpSeen`; al hacer clic abre el panel con la página y llama la mutación; con la mutación fallando el panel se abre igual
- [x] T035 [P] [US1] Test web `apps/web/src/domains/help/components/HelpPanel.test.tsx`: carga la página en el idioma de la app (es/en), se posiciona en el ancla, un enlace `help:` cambia la página dentro del panel con "volver", "Ir a la sección" navega y cierra; error de carga muestra `help.loadError` con reintento; cerrar no cambia la URL; la guía se muestra completa aunque las consultas de datos de la persona (cuentas, movimientos) estén fallando (FR-020)
- [x] T036 [US1] Test web `apps/web/src/domains/help/helpCoverage.test.tsx`: renderiza cada una de las 13 rutas principales (con los mocks de datos que ya usan sus tests) y verifica que exista un botón con nombre "Cómo funciona <sección>" para su `HelpScreen`; y las secundarias (detalle de cuenta en sus 3 pestañas, edición de cuenta, subsecciones de Perfil, detalle de columna, cartera del Panel); además, cada ítem de navegación de `AppLayout` (exportar su lista) corresponde a una sección de `HELP_SECTIONS` o está en una lista de exclusión explícita `HELP_EXCLUDED_NAV = ["/whats-new", "/help"]`, así una sección nueva sin guía hace fallar el test

### Implementación

- [x] T037 [US1] API: `addHelpSeen(userId, section)` en `apps/api/src/domains/user/domain/ports/user.repository.port.ts` e `infrastructure/prisma-user.repository.ts` (un `$executeRaw` `UPDATE "user" SET "helpSeenSections" = array_append("helpSeenSections", $2) WHERE id = $1 AND NOT ($2 = ANY("helpSeenSections"))`); exponer `helpSeenSections` en el mapeo del agregado y en el `CurrentUser` que arma `/auth/me` como `helpSeen`
- [x] T038 [US1] API: `apps/api/src/domains/user/application/commands/mark-help-seen.command.ts` + `.handler.ts` (registrado en `user.module.ts`) y `POST me/help/seen` en `presentation/auth.controller.ts` con `ZodValidationPipe(markHelpSeenRequestSchema)`, `@HttpCode(204)`; T031–T033 en verde; agregar el fake de `addHelpSeen` en `apps/api/test/unit/support/fake-ports.ts` y donde haya fakes inline de `UserRepositoryPort`
- [x] T039 [P] [US1] Web: `authApi.markHelpSeen(section)` en `packages/client/src/` y `apps/web/src/domains/help/hooks/useHelpSeen.ts` (lee `user.helpSeen ?? []`; `markSeen` optimista sobre el cache del usuario, sin bloquear)
- [x] T040 [US1] Web: `apps/web/src/domains/help/components/HelpArticle.tsx` (importa de `@finance/help/render`; carga con `loadHelpPage`, renderiza `renderHelpBody` en `prose-fik` con `linkHref` de la app; enlaces `help:` interceptados por un callback) y `apps/web/src/domains/help/lib/helpLinks.ts`. `HelpArticle` solo se importa con `React.lazy` (nunca de forma estática desde `AppLayout`, `HelpButton` ni `HelpPanel`)
- [x] T041 [US1] Web: `apps/web/src/domains/help/hooks/useHelpPanel.tsx` (`HelpPanelProvider` + `openHelp(screen)`) y `components/HelpPanel.tsx` (`SidePanel` de `@finance/ui`, pantalla completa bajo `sm`, historia interna para "volver", scroll al ancla al abrir, marca vista al abrir); montar el provider en `apps/web/src/app/AppLayout.tsx`; el contenido del panel es `React.lazy(() => import("../components/HelpArticle"))` con un esqueleto mientras carga, así `marked` y las URLs de capturas no entran en el bundle inicial (comprobar con `pnpm --filter @finance/web build` que el chunk de entrada no contiene `help-shot` ni `marked`); T035 en verde
- [x] T042 [US1] Web: `apps/web/src/domains/help/components/HelpButton.tsx` (ícono `CircleHelp`, `Button variant="ghost"`, punto con `AttentionDot`/estilo existente, `aria-label` con `help.button`) y prop `help?: HelpScreen` en `apps/web/src/shared/ui/page-header.tsx` que lo agrega a `actions`; T034 en verde
- [x] T043 [US1] Web: pasar `help` a `PageHeader` en `AccountsRoute`, `TransactionsRoute`, `ImportRoute`, `InstallmentsRoute`, `DebtsRoute`, `RecurringRoute`, `SavingsRoute`, `CustomFieldsRoute`, `TemplatesRoute`, `SupportRoute` (`apps/web/src/domains/*/routes/`)
- [x] T044 [US1] Web: poner `HelpButton` a mano en las pantallas sin `PageHeader`: `apps/web/src/app/DashboardPage.tsx` (`dashboard`; y `dashboard.wallet` junto al título de la cartera), `apps/web/src/domains/accounts/routes/AccountDetailRoute.tsx` (pantalla según la pestaña activa: `accounts.detail.movements`/`billing`/`cards`; con la prop `editing` — ruta `/accounts/:id/edit` — usa `accounts.edit`), `apps/web/src/domains/exchange-rates/routes/ExchangeRatesRoute.tsx`, `apps/web/src/domains/profile/routes/ProfileLayout.tsx` (pantalla según la subsección; `profile` en el resumen), el detalle de columna en `CustomFieldsRoute`; T036 en verde

**Checkpoint**: MVP — la guía se usa desde cualquier pantalla.

---

## Phase 5: User Story 2 — Pantalla "Cómo usar mifik" (Priority: P2)

**Goal**: índice + página por sección dentro de la app, con navegación entre páginas.

**Independent Test**: desde la barra lateral abrir "Cómo usar mifik", recorrer las 13 páginas con "siguiente" y "anterior", "Ir a la sección" lleva a su ruta.

- [x] T045 [P] [US2] Test `apps/web/src/domains/help/routes/HelpRoute.test.tsx`: `/help` muestra las 13 secciones agrupadas; `/help/installments` muestra la página con anterior = Importar y siguiente = Deudas; la primera (Panel) no tiene anterior y la última (Ayuda y sugerencias) no tiene siguiente; `/help/nope` → `/help`; ancho ≥ `HELP_PANES_MIN_WIDTH` (720) dos paneles, menor una columna; abrir una página la marca vista
- [x] T046 [US2] Implementar `apps/web/src/domains/help/routes/HelpRoute.tsx` (layout por ancho propio con `useElementWidth`), `HelpIndex.tsx`, `HelpPageView.tsx` (reusa `HelpArticle`; `help:` navega a `/help/<id>#<ancla>`); registrar `/help` y `/help/:section` en `apps/web/src/app/router.tsx` con `handle: { title: "nav.help" }` y chunk en `apps/web/src/app/lazyPages.ts`; T045 en verde
- [x] T047 [US2] Agregar el ítem `nav.help` (`CircleHelp`, `/help`) encima de `SUPPORT` en `apps/web/src/app/AppLayout.tsx` en la barra abierta, el rail (con `RailTip`) y la hoja "Más"; ajustar `AppLayout.test.tsx`
- [x] T048 [P] [US2] Enlace "Cómo usar mifik" (`support.helpLink`) en `apps/web/src/domains/support/routes/SupportRoute.tsx` y su test

---

## Phase 6: User Story 3 — Ayuda en el sitio público (Priority: P2)

**Goal**: `/es/ayuda/` y `/en/help/` con índice y 13 páginas, indexables, mismo texto que la app.

**Independent Test**: build del landing; las 28 rutas existen con canonical/hreflang/sitemap en pares, footer con "Ayuda", texto igual al de la app.

- [x] T049 [P] [US3] Ampliar `apps/landing/test/build.test.ts`: `/es/ayuda/` y `/en/help/` + 13 páginas por idioma; cada una con `<title>`, description, canonical, `hreflang` a su par, en `sitemap-*.xml` en par; `.help-shot` con dos `<picture>` y `loading="lazy"`; `data-access-slot` al final; sin `<script>` propio fuera de los del layout; footer de toda página con enlace a Ayuda; `/llms.txt` lista las páginas de Ayuda
- [x] T050 [US3] Agregar `help: { es: "ayuda", en: "help" }` a `LOCALIZED_SLUGS` y `"help"` a `PAGES` en `apps/landing/src/lib/language.ts`; `landing.meta.help.*`, `landing.help.*` (índice, "anterior/siguiente", CTA, migas) en `apps/landing/src/i18n/{es,en}.json`
- [x] T051 [US3] Crear `apps/landing/src/domains/help/lib/load.ts` (`buildHelpCatalog(helpFiles())` de `@finance/help/render` — el landing nunca hace glob sobre carpetas del paquete; `helpPath(lang, section, anchor?)`) y `apps/landing/src/domains/help/lib/sitemapPairs.mjs` (`helpSitemapPairs()` desde `HELP_SECTIONS` + índice), usado en `apps/landing/astro.config.mjs` (`LOCALIZED_PAIRS`)
- [x] T052 [US3] Crear `apps/landing/src/pages/[lang]/[help]/index.astro` (índice agrupado, JSON-LD `CollectionPage` + `ItemList` + `BreadcrumbList`) y `apps/landing/src/pages/[lang]/[help]/[section].astro` (h1, descripción, índice de apartados en `<details>`, cuerpo con `renderHelpBody` + `linkHref` del sitio, anterior/siguiente, CTA con `data-access-slot` como las guías, `paths` por idioma para canonical/hreflang/selector, JSON-LD `TechArticle` + `BreadcrumbList`)
- [x] T053 [P] [US3] Enlace "Ayuda" en `apps/landing/src/domains/landing/components/Footer.astro` (columna _mifik_, `landing.footer.help`) y las páginas de Ayuda en `apps/landing/src/domains/llms/lib/build.ts`
- [x] T054 [US3] `pnpm --filter @finance/landing build && pnpm --filter @finance/landing test:build && pnpm --filter @finance/landing typecheck`; T049 en verde
- [x] T055 [US3] Test `packages/help/test/render.test.ts` (ampliar) o `apps/landing/test/help-parity.test.ts`: para cada página e idioma, el HTML del sitio y el de la app (con sus `linkHref`) son iguales tras normalizar los `href` de `help:` (SC-003)

---

## Phase 7: User Story 4 — Primeros pasos enlazan a la guía (Priority: P3)

**Independent Test**: con cuenta nueva, el paso pendiente muestra "Cómo funciona" y abre la guía correcta.

- [x] T056 [P] [US4] Ampliar `apps/web/src/domains/accounts/components/FirstStepsCard.test.tsx`: el paso pendiente tiene "Cómo funciona" que llama `openHelp` con `accounts` / `transactions` / `dashboard.wallet`; los pasos hechos o futuros no lo muestran
- [x] T057 [US4] Implementar el enlace en `apps/web/src/domains/accounts/components/FirstStepsCard.tsx` (prop `onHelp(step)` o `useHelpPanel` directo; mapa paso → `HelpScreen` en `apps/web/src/domains/accounts/lib/onboarding.ts`); T056 en verde

---

## Phase 8: User Story 5 — Verificación antes de publicar (Priority: P3)

**Goal**: el contenido incompleto no llega a producción.

**Independent Test**: quitar una traducción o una variante de captura hace fallar `pnpm test` y el build del landing nombrando el archivo.

- [x] T058 [US5] Confirmar que `@finance/help` corre en `pnpm test` (Turborepo) y en el job de CI (`.github/workflows/ci.yml`, mismo job que los demás paquetes) y que `buildHelpCatalog` falla el build del landing con el nombre del archivo; prueba manual de quickstart §1 (renombrar `pages/debts/en.md`, borrar una variante) y restaurar

---

## Phase 9: Polish & Cross-Cutting

- [x] T059 [P] Agregar `helpSeen` a "Descargar mis datos" (perfil en JSON y hoja Perfil del Excel) en `apps/web/src/domains/profile/lib/personalData.ts` y su test
- [ ] T060 [P] Registro de Novedades `packages/release-notes/releases/guia-de-uso/{es,en}.md` (con los commits feat/fix que lo cubran) y título de versión en `packages/release-notes/releases/versions.json` si corresponde a la versión en curso
- [x] T061 Verificación final acotada: `pnpm --filter @finance/help test`, `pnpm --filter @finance/contracts test`, api unit + `pnpm test:integration:local test/integration/domains/user test/e2e/domains/user`, `pnpm --filter @finance/web test -- help accounts app support profile i18n`, landing build + test:build + typecheck, `pnpm typecheck`, `turbo run lint`, `pnpm format:check`, `pnpm check:boundaries`, `prisma migrate diff` sin diferencias, `pnpm audit --audit-level=high` (deps nuevas)
- [ ] T062 Quickstart completo a mano (§2–§5), incluido Lighthouse móvil de una página de Ayuda (SC-007), revisión del dueño del contenido de las 26 páginas y una prueba con al menos una persona que no conozca la app: con solo leer la guía de Movimientos y la de Cuotas, registra un movimiento y crea un plan de cuotas al primer intento (SC-006); anotar el resultado en `specs/043-usage-guide/quickstart.md`
- [x] T063 Memory sync: `.specify/memory/constitution.md` (bump MINOR: agregar `@finance/help` a la lista de paquetes compartidos de "Technology & Operational Constraints", registrar las devDependencies `playwright` y `sharp` con su motivo, contenido compartido + capturas generadas, columna `helpSeenSections`) y `CLAUDE.md` (bullet de la guía en la arquitectura, comando `pnpm help:shots`, estado del plan 043)

---

## Dependencies & Execution Order

- **Setup (T001–T004)** → **Foundational (T005–T014)** → **Contenido (T015–T030)** y **US1 (T031–T044)** pueden avanzar en paralelo: los tests de US1 usan páginas de prueba en memoria y T036 solo comprueba los botones; los casos positivos de T007 y la prueba manual necesitan el contenido.
- **US2 (T045–T048)** depende de T040 (`HelpArticle`) de US1.
- **US3 (T049–T055)** depende solo de Foundational + Contenido (no de la app).
- **US4 (T056–T057)** depende de T041 (`openHelp`).
- **US5 (T058)** depende de Contenido.
- **Polish** al final.

### Parallel opportunities

- T003, T004 en paralelo; T005–T007 en paralelo; T012, T013 en paralelo con el paquete.
- Las 13 páginas (T017–T029) son independientes entre sí.
- Tests de US1 T031–T035 en paralelo; T039 en paralelo con el API.
- US3 completo en paralelo con US1/US2 una vez listo el contenido.

```text
# Contenido en paralelo
T017 dashboard · T018 accounts · T019 transactions · T020 import · T021 installments · …

# US1 tests en paralelo
T031 handler · T032 adapter · T033 e2e · T034 HelpButton · T035 HelpPanel
```

## Implementation Strategy

1. **MVP** = Setup + Foundational + Contenido + US1: el "?" funciona en toda la app con texto y capturas reales.
2. **+US2** pantalla "Cómo usar mifik" y nav.
3. **+US3** sitio público (puede ir antes que US2: no comparte código de app).
4. **+US4, US5**, polish y memory sync.

Cada checkpoint deja la app en un estado publicable; nada se despliega hasta que el dueño revise el contenido (T062).
