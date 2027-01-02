# Implementation Plan: Pago automático de la tarjeta y corrección de facturaciones

**Branch**: `dev` | **Date**: 2027-01-01 | **Spec**: [spec.md](spec.md)

## Summary

Una revisión programada paga, con el mismo manejador del pago a mano, cada facturación que llegó a su fecha de pago. La configuración vive en `billing-settings`. Para los gastos olvidados, el servidor pregunta a qué facturación pertenecen y una sola función corrige total, pago, saldo, cupo y arrastre. Decisiones en [research.md](research.md) (R1–R10).

## Technical Context

- **Language/Version**: TypeScript, Node 24
- **Dependencies**: las actuales, ninguna nueva
- **Storage**: PostgreSQL 16, migración que solo agrega
- **Testing**: Vitest unit, integración y e2e; web con Testing Library
- **Constraints**: la app se publica antes que la API y la migración corre antes del cambio de contenedor, así que todo contrato es aditivo
- **Scale**: pocas facturaciones por día; una transacción por facturación

## Constitution Check

- I Dinero: strings y `@finance/money`; lo que el diálogo promete sale de la función que lo aplica. **Cumple**
- II Aislamiento: cuenta, origen, facturación y movimiento se verifican por `userId` antes de escribir. El cron es `scope: "system"` y cada pago va por un comando de usuario. **Cumple**
- III i18n: es/en con paridad. IV TDD: pruebas de reglas antes que los manejadores. **Cumple**
- VI Una tabla, un adaptador: cada columna la escribe su dominio; composición por puertos. **Cumple**
- [x] **Identificador**: sin tablas nuevas; ids de ruta con `rowId`.
- [x] **Idempotencia**: configuración y modo, forma (a); pago automático, estado bloqueado; crear e importar, forma (c); editar y eliminar, `expectedTotal` bajo bloqueo.
- [x] **FK del cuerpo**: `fromAccountId` (SetAutoPay) y `statementAnswers[].statementId` (debe ser una de las facturaciones que el servidor encontró para ese movimiento).

## Project Structure

```text
apps/api/prisma/                                   migración + schema
packages/contracts/src/{accounts,transactions,import}/
apps/api/src/domains/billing-settings/             config (puerto + adaptador)
apps/api/src/domains/credit-statement/domain/      auto-pay.ts, statement-correction.ts (puro)
apps/api/src/domains/credit-statement/application/ set-auto-pay, set-statement-auto-pay, pay-due-statements, statement-questions
apps/api/src/domains/transaction/, import/         pregunta y corrección
apps/api/src/infra/cron/statement-payment.cron.ts
apps/web/src/domains/accounts/, transactions/, import/, dashboard/
packages/i18n, packages/help/pages/accounts
```

## Complexity Tracking

Sin violaciones.
