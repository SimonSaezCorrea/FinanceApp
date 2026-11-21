# Research: Guía de uso de mifik (043)

Cada decisión cita lo que se encontró en el repo. Nada queda como NEEDS CLARIFICATION.

## R1 — Dónde vive el contenido: paquete nuevo `@finance/help`

- **Decision**: paquete de fuente nuevo `packages/help` (`@finance/help`, igual que `@finance/release-notes`): `pages/<section>/{es,en}.md`, `shots/<section>/<shot>/{desktop,phone}-{light,dark}.webp` + `shots/manifest.json` (ancho/alto de cada variante), `src/` (registro, parser, renderer, URLs de capturas, cargadores), `scripts/capture.mjs` y su configuración.
- **Rationale**: `@finance/release-notes` ya es exactamente esto: Markdown por idioma leído por el landing y la app, con su verificación y `import.meta.glob` (`src/lazy.ts`). `packages/i18n/legal` sirve para un archivo suelto, no para 26 páginas + ~600 imágenes + un script.
- **Alternatives**: `packages/i18n/help/` (mezcla catálogos de UI con contenido e imágenes); colección de contenido de Astro como las guías (la app no la puede leer).

## R2 — Formato de una página

- **Decision**: Markdown con frontmatter `title` y `description` (≤ 160) y cinco `##` obligatorios, en este orden y con id fijo igual en ambos idiomas: `{#purpose}` (Para qué sirve), `{#overview}` (Qué ves), `{#how}` (Cómo se hace), `{#good-to-know}` (Conviene saber), `{#related}` (Relacionado). Los apartados son `###` con `{#id}` explícito (mismo id en es y en). Captura = imagen con protocolo propio: `![texto alternativo](shot:accounts/create)`. Enlace a otra página = `[Movimientos](help:transactions#transfers)`. Cualquier otra imagen o protocolo desconocido es error que nombra el archivo.
- **Rationale**: ids explícitos dan anclas estables entre idiomas (FR-016a) y permiten verificarlas; la sintaxis estándar de imagen deja el texto alternativo obligatorio donde el autor lo ve.
- **Alternatives**: ids derivados del título (cambian por idioma); MDX (sólo Astro).

## R3 — Un solo renderer para el sitio y la app (SC-003)

- **Decision**: `@finance/help` expone `renderHelpBody(page, { linkHref, shot })` que convierte con **`marked`** (ya dependencia de la web; pasa a ser dependencia del paquete y la usa el landing a través de él) más hooks propios para `shot:`, `help:` y los `{#id}`. La app y el landing sólo aportan `linkHref` (a dónde lleva `help:x#y` en cada superficie). El HTML es igual salvo los `href` de esos enlaces; un test compara ambos renderizados normalizando los `href`.
- **Rationale**: el texto de la app y del sitio no puede divergir si sale de la misma función. El Markdown es nuestro (nunca input de usuario), igual que la política de privacidad, que ya se inserta como HTML.

## R4 — Elegir la variante de captura por tema y ancho (FR-004a)

- **Decision**: cada captura se renderiza como `<figure class="help-shot">` con dos `<picture>` (claro, oscuro); cada uno con `<source media="(max-width: 639px)" srcset=phone>` + `<img src=desktop loading="lazy" decoding="async" width height alt>`. CSS en `packages/ui` oculta el `<picture>` del otro tema según `html[data-theme]`, que el pre-paint y `ThemeProvider` ya dejan RESUELTO a `light`/`dark` (`packages/ui/prepaint.mjs`). Una imagen `lazy` dentro de un elemento `display:none` no se descarga, así que se baja una sola variante; cambiar tema o ancho cambia la imagen sin recargar. `width`/`height` salen de `shots/manifest.json` (sin saltos de diseño). 639 px = `sm` − 1, el corte de teléfono de la app.
- **Alternatives**: elegir en JS (no funciona sin JS en el sitio, parpadea); cuatro `<img>` (descarga de más).

## R5 — URLs de las capturas en Vite y Astro

- **Decision**: `src/shots.ts` usa `import.meta.glob("../shots/**/*.webp", { eager: true, query: "?url", import: "default" })`: ambas apps son Vite, emiten las imágenes con hash y sólo meten strings en el bundle. Same-origin: la CSP actual (`img-src 'self'`) alcanza, no se toca. El texto en la app se carga perezoso (`?raw`, un chunk por archivo, como `release-notes/src/lazy.ts`). Para que ni las URLs ni `marked` entren a la carga inicial, el paquete tiene dos entradas: `@finance/help` (registro de secciones y pantallas, lo único que importan `AppLayout` y `HelpButton`) y `@finance/help/render` (parser, renderer, capturas, cargadores, `helpFiles()` para el sitio), que la app importa solo desde componentes cargados con `React.lazy`.

## R6 — Registro de secciones y pantallas

- **Decision**: `src/sections.ts`: las 13 secciones `{ id, group, appPath, slug: { es, en } }` en orden de la navegación (`dashboard`, `accounts`, `transactions`, `import`, `installments`, `debts`, `recurring`, `savings`, `exchange-rates`, `custom-fields`, `templates`, `profile`, `support`) y `HELP_SCREENS`: clave de pantalla → `{ section, anchor? }` (p. ej. `accounts.detail.billing` → `accounts#billing`, `profile.security` → `profile#security`). La lista de ids de sección vive además, sin zod, en `@finance/contracts/help-sections` (la necesita el API para validar). `@finance/help` la importa de ahí (paquete → paquete, permitido).
- **Rationale**: el "?" recibe una `HelpScreen` tipada: una pantalla inexistente no compila, y un ancla inexistente la detecta el test de R9.

## R7 — "Guía vista" guardada en la cuenta (FR-016b)

- **Decision**: columna `User.helpSeenSections String[] @default([])` (misma forma que `extraCurrencies`). `POST /auth/me/help/seen` `{ section }` (zod enum de `help-sections`), 204, autenticado. Se escribe con UN `UPDATE … SET "helpSeenSections" = array_append(…) WHERE id = $user AND NOT ($section = ANY(…))` vía un método angosto del puerto (`addHelpSeen`), nunca `saveFields` de un arreglo leído antes (dos marcas simultáneas perderían una). `CurrentUser.helpSeen: string[]` (opcional en el contrato para una API anterior). Web: actualización optimista del cache de `/auth/me`, la mutación no bloquea abrir la guía; si falla, la marca puede volver (FR-016b).
- **Idempotency (Principio VII)**: forma (a)/(b): el estado final es "la sección está en el conjunto"; repetir no cambia nada y la condición del UPDATE lo garantiza atómicamente. Sin `Idempotency-Key`: no mueve dinero.
- **Isolation (II)**: el `userId` sale del JWT; el cuerpo no trae ninguna FK.
- **Alternatives**: tabla propia (excesivo para ≤ 13 valores sin atributos); `localStorage` (descartado en clarify Q5).

## R8 — Script de capturas

- **Decision**: `pnpm help:shots` → `packages/help/scripts/capture.mjs` con **`playwright`** (Chromium) y **`sharp`** (PNG → WebP q≈80), ambas devDependencies de `@finance/help` (nunca llegan a un build). Requiere API y web locales (`pnpm dev`) con la base sembrada (`pnpm db:seed`); entra con el usuario demo por `POST /api/v1/auth/login` (RUT `123456785`, `demo1234`). **Se niega** si la URL de la app no es `localhost`/`127.0.0.1`. Para cada captura declarada en `shots.config.mjs` (`{ id, path, ready, steps?, phone?: {path?, steps?}, clip? }`) y cada variante: fija tema (preferencia de la cuenta vía `PATCH /auth/me/preferences` + `localStorage`, `hideBalances: false`), viewport (escritorio 1280×800 @1x, teléfono 390×844 @2x), `reducedMotion: "reduce"`, reloj fijo (`page.clock.setFixedTime`, fecha en la configuración) y espera `ready`. Escribe la imagen y actualiza `manifest.json`. Una captura cuyo `ready` no aparece falla nombrando id y variante.
- **Rationale**: reproducible (FR-004b) y ~150 capturas × 4 sin trabajo manual. El reloj fijo evita "hace 3 días" distintos entre corridas.
- **Limitación**: los datos demo son los del seed; si el seed cambia, se regeneran.

## R9 — Verificación (FR-021)

- **Decision**: (1) `packages/help/test/catalog.test.ts` (corre en `pnpm test`/CI): 13 secciones × 2 idiomas, frontmatter, los cinco `##` en orden, los mismos `###` ids en ambos idiomas, cada `shot:` con sus 4 archivos y su entrada en `manifest.json` y texto alternativo no vacío, cada `help:` apunta a sección/ancla existente, cada `HELP_SCREENS` apunta a un ancla existente, ningún archivo huérfano. (2) `buildHelpCatalog` lanza nombrando el archivo, así el build del landing también se detiene. (3) Test de la web: cada una de las 13 rutas renderiza su "?" con su pantalla.

## R10 — Superficies

- **Landing**: `help` entra a `LOCALIZED_SLUGS` (`ayuda`/`help`); rutas `src/pages/[lang]/[help]/index.astro` y `[help]/[section].astro`; `paths` por página para canonical/hreflang/selector de idioma (como las guías); `helpSitemapPairs()` en `astro.config.mjs`; link en el footer (columna _mifik_); JSON-LD `CollectionPage`+`ItemList` (índice) y `TechArticle`+`BreadcrumbList` (página); CTA con `data-access-slot`; `/llms.txt` lista las páginas de Ayuda. Sin JS propio.
- **App**: rutas `/help` y `/help/:section` (chunk perezoso, dos paneles por ancho propio como Novedades); `HelpPanelProvider` en `AppLayout` con `openHelp(screen)` que monta un `SidePanel` (pantalla completa bajo `sm`) sobre la ruta actual, sin navegar (FR-017); `HelpButton` (ícono `CircleHelp`, nombre "Cómo funciona <sección>", punto suave si no vista); `PageHeader` gana `help?: HelpScreen`; las pantallas sin `PageHeader` (Panel, detalle de cuenta, Perfil, Tipos de cambio) lo ponen a mano. Enlaces `help:` dentro del panel abren otra página en el mismo panel. Nav: ítem `nav.help` encima de `nav.support` en barra, rail y "Más". `/support` enlaza a `/help`. `FirstStepsCard`: "Cómo funciona" por paso pendiente → `openHelp` (`accounts`, `transactions`, `dashboard#wallet`).
