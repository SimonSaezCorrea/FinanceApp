# Tasks: Categorías personalizadas con ícono propio

**Input**: `specs/044-custom-categories/` (plan, spec, research R1–R12, data-model, contracts/categories.md, quickstart)
**Tests**: incluidos (Constitución IV, TDD: cada bloque de pruebas va ANTES y debe fallar primero).
**Formato**: `- [ ] ID [P] [USn] descripción con ruta` · `[P]` = archivos distintos, sin dependencia pendiente.

## Phase 1: Setup

- [x] T001 Migración `apps/api/prisma/migrations/<ts>_custom_categories/migration.sql` + `apps/api/prisma/schema.prisma` (`Category`: `userId?` FK `user` Cascade, `name?`, `icon?`, `nameKey?`, `code` nullable, índice `(userId)`, único parcial `(userId,nameKey) WHERE userId IS NOT NULL`, CHECK catálogo-XOR-propia de data-model.md); `pnpm --filter @finance/api exec prisma generate`
- [x] T002 [P] Contratos en `packages/contracts/src/reference/`: `categoryIcon` (enum ~60 claves, R6), `CUSTOM_CATEGORY_LIMIT`=30, `CUSTOM_CATEGORY_NAME_MAX`=30, `categorySchema` ampliado (`code` nullable, `name?`, `icon?`, `isCustom?`), `createCategorySchema`, `updateCategorySchema`, `removeCategorySchema` (`replaceWith`), `categoryDeletionImpactSchema`, `normalizeCategoryName` (minúsculas, sin tildes, espacios colapsados), `CATALOGUE_CATEGORY_NAMES` (es+en normalizados); `isCategorySelectable` sin cambio; exportar y `pnpm --filter @finance/contracts build`
- [x] T003 [P] Test `packages/contracts/src/reference/categories.test.ts`: normalización, esquemas, y que `CATALOGUE_CATEGORY_NAMES` coincide con `categories.*` de `packages/i18n/src/{es,en}.json`

## Phase 2: Foundational (bloquea todas las historias)

- [x] T004 Tests unit `apps/api/test/unit/domains/category/domain/category-policy.spec.ts` ampliado: `assertSelectableCategory(lookup, userId, id, type)` — ajena ⇒ `CATEGORY_NOT_FOUND`, propia compatible ok, propia de tipo incompatible ⇒ `CATEGORY_NOT_ALLOWED`
- [x] T005 Cambiar firmas de puertos en `apps/api/src/domains/category/domain/ports/{category-lookup,category.repository}.port.ts` (`findById(userId,id)`, `findAll(userId)`) y `infrastructure/prisma-category.repository.ts` (`where: OR userId null | userId`; `toContract` con name/icon/isCustom); `category-policy.ts` recibe `userId`
- [x] T006 Actualizar los llamadores de `CategoryLookupPort.findById`/`assertSelectableCategory` pasando `userId` (lista por grep): `transaction/application/commands/{create,update}-transaction.handler.ts`, `{create,update}-transfer.handler.ts`, `queries/summarize-*.handler.ts`, `installment-plan/.../{create,update}-installment-plan.handler.ts`, `recurring-expense/.../{create,update}-recurring-expense.handler.ts`, `import/.../{import-template,import-transactions,preview-template}` + `template-context.loader.ts`, `movement-template/application/{reference-ports.provider,template-references}.ts`; actualizar fakes en `apps/api/test/unit/support/fake-ports.ts` (`fakeCategoryLookup`) y helpers de integración/e2e
- [x] T007 `GET /categories` toma `@CurrentUser` en `presentation/categories.controller.ts` + `queries/list-categories.{query,handler}.ts`; test e2e `apps/api/test/e2e/domains/category/categories.http.spec.ts`: dos usuarios, ninguno ve las propias del otro (SC-004)
- [x] T008 [P] (tras T002) Web base: `apps/web/src/domains/reference/hooks/useCategoryCatalog.tsx` — `nameOf` usa `name` si existe, `iconOf(id)` (clave de ícono o código), `optionsFor` incluye propias; `shared/lib/categoryIcons.ts` + `shared/ui/category-icon.tsx` mapa clave→Lucide para `categoryIcon`; `domains/reference/components/CategoryIcon.tsx` por id; tests `category-icon.test.tsx`/`useCategoryCatalog` (toda clave del enum tiene componente)

**Checkpoint**: la app se comporta igual que hoy; propias aún no se pueden crear.

## Phase 3: US1 — Crear una categoría propia y usarla (P1) 🎯 MVP

**Prueba independiente**: crear «Mascota» (gastos), usarla en un gasto, verla con nombre e ícono; no sale en ingresos; otra persona no la ve.

- [x] T009 [P] [US1] Tests unit `apps/api/test/unit/domains/category/domain/custom-category.aggregate.spec.ts`: nombre vacío/largo, ícono inválido, duplicado propio y contra catálogo es/en (`CATEGORY_NAME_TAKEN` con `conflict`), tope 30 (`CATEGORY_LIMIT_REACHED`), `kind` válido
- [x] T010 [P] [US1] Tests integración `apps/api/test/integration/domains/category/create.integration.spec.ts`: crear, único `(userId,nameKey)`, 20 creaciones concurrentes al borde del tope ⇒ nunca >30, CHECK de BD
- [x] T011 [P] [US1] Test e2e `apps/api/test/e2e/domains/category/create-category.http.spec.ts`: `POST /categories` + `Idempotency-Key` (replay = misma respuesta, sin duplicado), usar la categoría en `POST /transactions`/`/installments`/`/recurring` (tipo incompatible ⇒ `CATEGORY_NOT_ALLOWED`; ajena ⇒ `CATEGORY_NOT_FOUND`)
- [x] T012 [US1] Dominio `apps/api/src/domains/category/domain/{custom-category.aggregate.ts,errors.ts}` y puerto `category.repository.port.ts` (`createWithinLimitWithTx`, `existsByNameKey`)
- [x] T013 [US1] `apps/api/src/domains/category/application/commands/create-category.{command,handler}.ts` (`BaseIdempotentCommandHandler`, op `category.create`, bloqueo por usuario para el tope, valida vs `CATALOGUE_CATEGORY_NAMES`) + adaptador Prisma + `presentation/categories.controller.ts` `POST` con `requireIdempotencyKey`; registrar en `category.module.ts`
- [x] T014 [P] [US1] Web api+hook `apps/web/src/domains/categories/{api/categoriesApi.ts,hooks/useCategoryMutations.ts}` (`useIdempotencyKey`, invalida `["categories"]`)
- [x] T016 [US1] i18n es/en: `categories.*` UI y `errors.CATEGORY_*` en `packages/i18n/src/{es,en}.json` (paridad; ANTES de T015)
- [x] T015 [US1] Web `apps/web/src/domains/categories/components/CategoryFormPanel.tsx` (nombre, selector de ícono como el de metas, tipo; errores por código) + test

**Checkpoint US1**: API crea y valida; faltan puntos de entrada web (US2/US4).

## Phase 4: US2 — Crear desde el selector (P2)

**Prueba independiente**: con el formulario de movimiento escrito, crear categoría desde el selector; queda elegida y el formulario intacto.

- [x] T017 [P] [US2] Test `apps/web/src/domains/transactions/components/TransactionFormPanel.categoryCreate.test.tsx`: opción «+ Nueva categoría» abre el panel, tipo propuesto = tipo del movimiento, al guardar selecciona el id y conserva monto/descripción
- [x] T018 [US2] Componente compartido `apps/web/src/domains/categories/components/CategorySelectField.tsx` (envuelve `FormSelectField` con «+ Nueva categoría», abre `CategoryFormPanel` apilado, `onCreated(id)`)
- [x] T019 [US2] Usarlo en los tres formularios (FR-016): `TransactionFormPanel`, `InstallmentFormPanel`, `RecurringFormPanel` (y el selector de plantillas de movimiento si usa `optionsFor`)

## Phase 5: US3 — Editar y eliminar (P2)

**Prueba independiente**: renombrar se refleja en los registros; eliminar con reasignación deja todo bajo el destino; tipo incompatible se bloquea.

- [x] T020 [P] [US3] Tests unit `.../category/application/{update,remove}-category.handler.spec.ts`: `CATEGORY_KIND_IN_USE` con conteos, `CATEGORY_NOT_EDITABLE` (catálogo/sistema), destino inválido/ajeno, `replaceWith` compatible con tipos presentes
- [x] T021 [P] [US3] Tests integración `.../category/remove.integration.spec.ts`: reasigna movimientos, cuotas, gastos fijos y plantillas, atómico (rollback si falla un puerto), 6 DELETE concurrentes ⇒ una reasignación; e2e `remove-category.http.spec.ts` (`deletion-impact`, replay con misma clave, otra persona ⇒ 404)
- [x] T022 [US3] Puertos hoja `countByCategory(userId,categoryId)` y `reassignCategoryWithTx(tx,userId,from,to|null)` en `transaction`, `installment-plan`, `recurring-expense`, `movement-template` (puerto + adaptador Prisma, cada dominio solo su tabla)
- [x] T023 [US3] Handlers `update-category` (revisa `kind` vs uso por tipo, R7), `remove-category` (idempotente op `category.remove`; lock+reasignar+borrar en una `$transaction`), query `get-category-deletion-impact`; rutas `PATCH`, `DELETE`, `GET :id/deletion-impact` en el controller; `category.module.ts` importa las hojas
- [x] T024 [P] [US3] Web `apps/web/src/domains/categories/components/DeleteCategoryConfirm.tsx` (conteos por grupo, «reasignar a…» solo categorías compatibles / «dejar sin categoría») y edición en `CategoryFormPanel` (tipo bloqueado con motivo y conteo) + tests

## Phase 6: US4 — Sección «Categorías» (P3)

**Prueba independiente**: la sección lista propias con conteo de uso y catálogo en solo lectura.

- [x] T025 [P] [US4] Test `apps/web/src/domains/categories/routes/CategoriesRoute.test.tsx`: propias con ícono/tipo/conteo y acciones; catálogo sin acciones; estado vacío; tope alcanzado deshabilita «Nueva»
- [x] T026 [US4] `usageCount` opcional (solo en propias) en `GET /categories` vía `countByCategory` (puertos de T022); test e2e
- [x] T027 [US4] `apps/web/src/domains/categories/routes/CategoriesRoute.tsx` (dos paneles por ancho como `custom-fields`) + ruta en `apps/web/src/app/router.tsx`, ítem en `apps/web/src/app/nav/navItems.ts` (grupo Configuración, pinnable, palette), `tabTitle`; en la MISMA tarea, ayuda: exclusión motivada en `HELP_EXCLUDED_NAV` (guía con capturas = seguimiento)

## Phase 7: Cuentas, datos y plantilla (cross-cutting FR-014/FR-017)

- [ ] T029 [P] Test integración borrado de cuenta: `apps/api/test/e2e/domains/user/delete-account.http.spec.ts` ampliado — propias eliminadas (cascada); y «Descargar mis datos»: `apps/web/src/domains/profile/lib/personalData.ts` incluye `customCategories` (+ test)
- [x] T030 [P] Tests `apps/web/src/domains/import/lib/resolveTemplate.test.ts` y api `import-template` e2e: nombre desconocido ⇒ `newCategories` (tipo inferido), tope ⇒ `IMPORT_CATEGORY_LIMIT`, preview cuenta `categoriesToCreate`, REPLACE no borra propias
- [x] T031 `packages/contracts/src/imports` (`newCategories`, preview), `import/application/commands/import-template.handler.ts` + `preview-template.handler.ts` (crear dentro de la `$transaction`, mapear nombre→id), `apps/web/src/domains/import/lib/{resolveTemplate,templateData,buildTemplate}.ts` (exporta `name` de propias, reconoce propias por nombre)

## Phase 8: Polish

- [x] T032 Revisar que filtros (`TransactionFiltersBar`), Panel (`SpendBreakdown`/categorías), cuotas y gastos fijos usan `nameOf/iconOf` (SC-002); test de humo por pantalla
- [ ] T033 Ejecutar quickstart.md completo; `pnpm typecheck`, lint, `format:check`, `check:boundaries`, `pnpm test:integration:local` de category/transaction/import/user, `prisma migrate diff` sin diferencias; probar migración con `pnpm db:clone-prod`
- [x] T034 Memoria: constitución (bump, §VI cuenta de tablas/`category` con `userId`), `CLAUDE.md` (bullet `category`: ya no solo global; nuevos endpoints/errores), `docs/PENDING.md` Movimientos §2, `specs` plan→«implementado»

## Dependencias y orden

- Setup → Foundational → US1 (MVP) → {US2, US3} en paralelo → US4 → Fase 7 → Polish.
- US2 depende de T015 (panel). US3 y US4 dependen de T013. T026 antes de T027. T031 depende de T013.
- T006 es el cambio más amplio (≈25 archivos): hacerlo en un solo commit con T005 para no dejar el repo sin compilar.

## Paralelo

Setup: T002‖T003. Foundational: T008 en paralelo con T004–T007. US1: T009‖T010‖T011 (tests) y T014‖T016. US3: T020‖T021, T024 tras T023. Fase 7: T029‖T030.

## Estrategia

MVP = Setup + Foundational + US1 + T015 (se usa vía API y, junto con US2, desde el formulario). Entregar US2 enseguida (valor percibido), luego US3, US4, plantilla. Cada fase queda desplegable: migración solo agrega columnas, contrato compatible (research R2).
