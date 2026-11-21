# Quickstart: validar la guía de uso (043)

## Prerrequisitos

- Docker con la base de desarrollo (`pnpm db:reset` o una base ya sembrada con `pnpm db:seed`).
- `pnpm install`; `pnpm --filter @finance/api exec prisma migrate dev` aplica la columna nueva.
- Navegador de Playwright: `pnpm --filter @finance/help exec playwright install chromium` (una vez).

## 1. Contenido completo (FR-021, SC-001, SC-005)

```bash
pnpm --filter @finance/help test
```

Pasa con 13 × 2 páginas. Prueba negativa: renombrar `pages/debts/en.md` → falla nombrando `debts/en.md`; borrar `shots/accounts/create/phone-dark.webp` → falla nombrando la captura y la variante; restaurar → pasa.

## 2. Capturas (FR-004b)

```bash
pnpm dev                 # api :3001, web :5173
pnpm help:shots          # o: pnpm help:shots -- accounts   (solo una sección)
```

Escribe 4 variantes por captura y `shots/manifest.json`. Con `HELP_SHOTS_URL=https://app.mifik.cl` se niega. Correr dos veces seguidas sin cambios: `git status` sin diferencias en `shots/`. Revisar a mano que ninguna muestre datos reales (SC-004).

## 3. API

```bash
pnpm --filter @finance/api test:unit -- help-seen
pnpm test:integration:local test/e2e/domains/user/help-seen
```

`POST /auth/me/help/seen {section:"debts"}` → 204; repetir → 204 y una sola vez en `GET /auth/me`.helpSeen; `{section:"nope"}` → 400; sin cookie → 401.

## 4. App

```bash
pnpm --filter @finance/web test -- help
```

A mano en `http://localhost:5173` (usuario demo):

1. Cuotas → el "?" tiene punto → abrirlo: panel con la guía de Cuotas; el punto desaparece; cerrar: la pantalla igual (abrir antes un formulario y comprobar que sigue).
2. Detalle de una tarjeta de crédito → pestaña Facturación → "?" → Cuentas en el apartado de facturación.
3. Cambiar tema claro/oscuro con el panel abierto → la captura cambia sin recargar. Achicar la ventana bajo 640 px → captura de teléfono.
4. Barra lateral → "Cómo usar mifik" (encima de "Ayuda y sugerencias") → recorrer con "siguiente".
5. App en inglés → la guía en inglés.

## 5. Sitio

```bash
pnpm --filter @finance/landing build && pnpm --filter @finance/landing test:build
pnpm --filter @finance/landing preview
```

`/es/ayuda/` y `/en/help/` con 13 páginas; canonical/hreflang/sitemap en pares; footer con "Ayuda"; selector de idioma lleva al par; el texto coincide con la app (test `help` de `@finance/help` compara renders). Lighthouse móvil de una página: mismo puntaje que una guía (SC-007).
