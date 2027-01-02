# Contratos HTTP

Todos exigen sesión; los campos nuevos de respuesta son opcionales.

## Configuración

- `PUT /accounts/:id/autopay` `{ enabled: true, fromAccountId }` o `{ enabled: false }` → `CreditStatement[]`. Forma (a): estado absoluto; activar de nuevo conserva «desde cuándo». Errores: `ACCOUNT_NOT_FOUND`, `AUTOPAY_NOT_ALLOWED` (no es tarjeta), `AUTOPAY_SOURCE_NOT_ALLOWED`.
- `PUT /accounts/:id/credit-statements/:statementId/autopay` `{ automatic: boolean }` → `CreditStatement[]`. Forma (a). Errores: `STATEMENT_NOT_FOUND`, `STATEMENT_ALREADY_PAID`.

`BankAccount.autoPay?: { fromAccountId: string | null, since: string } | null`
`CreditStatement.autoPay?: { status, date, fromAccountId, error } | null`, `CreditStatement.autoPaid?: boolean`
`Transaction.automaticPayment?: boolean`

## La pregunta

`409 STATEMENT_ANSWER_REQUIRED`, `details.questions[]`:

```ts
{ statementId, accountId, periodStart, closedAt, currency,
  kind: "JOIN" | "CHANGE",            // JOIN: se elige; CHANGE: solo se confirma
  settled: "UNPAID" | "FULL" | "SHORT" | "IMPORTED",
  foreign: boolean,
  currentTotal, newTotal,             // mismas funciones que aplica el servidor
  blocked: string | null }            // código que impide incluirlo
```

`statementAnswers?: { statementId, include: boolean, expectedTotal }[]` en `POST /transactions`, `PATCH /transactions/:id`, `DELETE /transactions/:id` (cuerpo) y `POST /import/transactions`.

Errores al aplicar: `STATEMENT_CHANGED`, `STATEMENT_CORRECTION_TOO_LOW`, `PAYMENT_CARRY_OVER_SETTLED`, más las reglas de saldo de la cuenta de origen. Responder `include: false` a una pregunta `CHANGE` vuelve a responder la pregunta: el cambio no se hace.

Idempotencia: `POST` forma (c), como hoy; `PATCH` y `DELETE` por `expectedTotal` bajo bloqueo (R7).
