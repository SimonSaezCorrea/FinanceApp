# Tasks: Pago automático y corrección de facturaciones

Formato: `- [ ] ID [P] [USn] descripción`. Las pruebas de cada bloque van primero.

## Fase 1: Base

- [ ] T001 Migración `20270102120000_statement_autopay` + `schema.prisma`
- [ ] T002 [P] Contratos: `autoPay`, `autoPaid`, `automaticPayment`, `setAutoPaySchema`, `setStatementAutoPaySchema`, `statementAnswersSchema`, `statementQuestionSchema`
- [ ] T003 [P] Pruebas + `credit-statement/domain/auto-pay.ts` (estado, día de Chile, fecha del pago)
- [ ] T004 [P] Pruebas + `credit-statement/domain/statement-correction.ts` (tabla R7)
- [ ] T005 Ventana de fechas con `statementPinned` en `netForPeriod` y `relinkToStatementWithTx` (integración)

## Fase 2: US1 — Se paga sola

- [ ] T006 [US1] Puertos y adaptadores: configuración, candidatas, error, modo
- [ ] T007 [US1] Pruebas + agregado: `payTowards` automático, `undoPayment` excluye
- [ ] T008 [US1] Pruebas + `SetAutoPay`, `PayDueStatements`, marca `automatic` en el pago, cron
- [ ] T009 [US1] DTOs (cuenta, facturación, movimiento) y controlador
- [ ] T010 [US1] Integración: dos revisiones y un pago a mano a la vez = un pago; prepago; otra moneda; vencida antes de activar
- [ ] T011 [US1] Web: configuración en Facturación, estado en cada fila, origen del movimiento

## Fase 3: US3 y US4 — Control y avisos

- [ ] T012 [US3] `SetStatementAutoPay` + integración deshacer → excluida → reincorporar → se paga
- [ ] T013 [US3] Web: «No pagar sola esta vez» / «Volver a pagar sola»
- [ ] T014 [US4] Integración: sin saldo, origen eliminado o inactivo, reintento
- [ ] T015 [US4] Web: «Requiere atención» (fallo, cuenta en negativo, sin aviso si se paga sola)

## Fase 4: US2 — Gastos olvidados

- [ ] T016 [US2] `statement-questions.ts` + crear movimiento (unit, integración, e2e)
- [ ] T017 [US2] Editar y eliminar movimiento (ídem)
- [ ] T018 [US2] Integración «próxima» → generar → sincronizar ambas
- [ ] T019 [US2] Importar cartola
- [ ] T020 [US2] Web: diálogo de la pregunta en crear, editar, eliminar e importar

## Fase 5: US5 — Cuadrar

- [ ] T021 [US5] Web: «Cuadrar con el banco» + pruebas

## Fase 6: Cierre

- [ ] T022 i18n es/en, guía de uso, CLAUDE.md, constitución, `docs/PENDING.md`
- [ ] T023 Revisión: typecheck, lint, formato, boundaries, pruebas de los dominios tocados
- [ ] T024 Nota de novedades, commits y CI en `dev`
