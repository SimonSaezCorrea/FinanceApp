# Implementation Plan: Categorías personalizadas con ícono propio

**Branch**: `044-custom-categories` | **Date**: 2026-12-13 | **Spec**: [spec.md](spec.md)

## Summary

Cada persona crea categorías de movimientos con nombre, ícono (set fijo) y tipo (gastos/ingresos/ambos).
Se guardan en la MISMA tabla `category` (ya planeado en `docs/PENDING.md` Movimientos §2): tres columnas
nuevas — `userId` (null = catálogo global), `name` e `icon` — más `code` pasa a nullable (solo el catálogo
lo tiene). Así las FK `categoryId` de movimientos, cuotas, gastos fijos y plantillas siguen apuntando a una
sola tabla y no hay FK polimórfica. El aislamiento se aplica en el adaptador (`userId IS NULL OR userId = :me`).
Backend nuevo: `POST/PATCH/DELETE /categories` y `GET /categories/:id/deletion-impact` en el dominio `category`;
`GET /categories` pasa a ser por usuario. Web: sección «Categorías» (Configuración), «+ Nueva categoría» en
el selector y reemplazo del par `nameOf/codeOf` por una resolución que usa `name`/`icon` cuando existen.

## Technical Context

**Language/Version**: TypeScript, Node 22
**Primary Dependencies**: NestJS 11 + `@nestjs/cqrs`, Prisma 7, zod (contracts), React 19 + TanStack Query, lucide-react. Sin dependencias nuevas.
**Storage**: PostgreSQL — migración expand-compatible (columnas nuevas, `code` nullable).
**Testing**: Vitest unit/integration/e2e (`pnpm test:integration:local`), web vitest.
**Target Platform**: web SPA + API.
**Project Type**: monorepo web-service + SPA.
**Performance Goals**: SC-006 — 30 propias no degradan selectores/listas (una sola lista `GET /categories`, ya cacheada por TanStack Query).
**Constraints**: API nunca devuelve texto localizado (el nombre propio es dato del usuario, no traducción); despliegue: la web sale antes que la API y la migración corre antes del swap → expand-only, contrato compatible con clientes viejos.
**Scale/Scope**: ≤ 30 propias/persona; 4 tablas referencian `categoryId`.

## Constitution Check

- I Money: no aplica. II Aislamiento: **cumple** — ver puertos abajo. III i18n: textos nuevos en es/en con test de paridad; el nombre propio no se traduce. IV TDD: tareas con pruebas primero. V SDD/memoria: sincronizar constitución (bump) + CLAUDE.md al implementar. VI DDD/una tabla = un dominio: `category` sigue siendo dueño de la tabla; las reasignaciones masivas en otras tablas van por puertos `*WithTx` de cada dominio dueño (transaction, installment-plan, recurring-expense, movement-template), NO por `prisma` cruzado. VII idempotencia, VIII ids: ver gates.

**Data gates:**

- [x] **Identificador**: `Category.id` ya es UUID v7 (`@default(uuid(7))`); ids de ruta validados con `rowId`.
- [x] **Idempotencia** (declarada por endpoint):
  - `POST /categories` → **(b) llave natural**: índice único parcial `(userId, nameKey)`; el tope de 30 se cuenta bajo un lock consultivo por persona. (Se decidió NO usar `Idempotency-Key`: no mueve dinero y es el mismo precedente de `custom-field`.)
  - `PATCH /categories/:id` → **(a)** estado absoluto (reemplazo de campos), repetirlo es no-op.
  - `DELETE /categories/:id` con reasignación → **(a)** estado terminal: una `$transaction` que bloquea la fila (`FOR UPDATE`), reasigna y borra; un reintento ya no la encuentra y responde `CATEGORY_NOT_FOUND`.
- [x] **Ownership de FK**: `categoryId` en cuerpos de movimiento/cuota/gasto fijo/plantilla/importación se verifica en `assertSelectableCategory` vía `CategoryLookupPort.findById(userId, id)`: una categoría con `userId` ajeno ⇒ `CATEGORY_NOT_FOUND` (indistinguible de inexistente). `replaceWith` del DELETE se verifica igual. `userId` jamás viene del cuerpo.

Re-evaluado tras el diseño: sin violaciones.

## Project Structure

### Documentation

```text
specs/044-custom-categories/
├── plan.md  research.md  data-model.md  quickstart.md
├── contracts/categories.md
└── tasks.md   # /speckit-tasks
```

### Source Code

```text
apps/api/prisma/{schema.prisma, migrations/<ts>_custom_categories/}
packages/contracts/src/reference/            # categorySchema + create/update/remove/impact schemas, CATEGORY_ICONS, CATALOGUE_CATEGORY_NAMES
apps/api/src/domains/category/               # aggregate, commands (create/update/remove), queries (list per user, deletion-impact), controller, port changes
apps/api/src/domains/{transaction,installment-plan,recurring-expense,movement-template}/   # + reassignCategoryWithTx / countByCategory (puertos, hojas)
apps/api/src/domains/{import,user}/          # plantilla crea categorías; cascada al borrar cuenta; exportación de datos
apps/web/src/domains/reference/              # useCategoryCatalog (nameOf/iconOf), CategoryIcon por icono
apps/web/src/domains/categories/             # ruta /categories, panel de formulario, DeleteCategoryConfirm
apps/web/src/app/nav/navItems.ts, router.tsx, i18n es/en, docs/PENDING.md
```

**Structure Decision**: extender el dominio-tabla `category` existente; cero tablas nuevas.

## Complexity Tracking

| Decisión                                                       | Por qué                                       | Alternativa descartada                                                        |
| -------------------------------------------------------------- | --------------------------------------------- | ----------------------------------------------------------------------------- |
| `code` nullable + `name`/`icon`/`userId` en la misma tabla     | Una sola FK `categoryId` en 4 tablas          | Tabla `custom-category` ⇒ FK polimórfica o duplicar columnas FK               |
| Check de duplicado vs catálogo con lista estática en contracts | La API no devuelve ni conoce texto localizado | Importar `@finance/i18n` en la API (nueva dependencia hacia un paquete de UI) |
