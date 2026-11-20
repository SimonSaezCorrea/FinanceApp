# Contract — `/api/v1/support/messages` (042)

Todas con `JwtAuthGuard`; acotadas al `userId` de la sesión. Esquemas en
`packages/contracts/src/support/` (`support` en el barrel).

## Tipos

```ts
supportMessageType = "SUPPORT" | "ADVICE" | "CHANGE_REQUEST" | "BUG_REPORT" | "OTHER"
supportMessageClass = "PRODUCT" | "HELP"            // messageClass(type)
supportMessageStatus = "RECEIVED" | "IN_REVIEW" | "ANSWERED"
supportErrorKind = "CRASH" | "SERVER" | "NOT_FOUND"

SupportMessage {
  id: rowId
  type, class, status
  subject: string, body: string
  technical: { section: string|null, appVersion: string|null, browser: string|null,
               errorKind: supportErrorKind|null, errorCode: string|null } | null
  createdAt: ISO, answeredAt: ISO|null
}
```

Constantes: `SUPPORT_SUBJECT_MAX = 120`, `SUPPORT_BODY_MAX = 4000`, `SUPPORT_DAILY_LIMIT = 5`,
`SUPPORT_HELP_RETENTION_MONTHS = 6`.

## POST `/support/messages`

- Header `Idempotency-Key` (requerido). Operación `supportMessage.create`. 201.
- Body `createSupportMessageSchema`:

```ts
{
  type: supportMessageType,
  subject: string (trim, 1..120),
  body: string (trim, 1..4000),
  technical: null | {
    section: string ≤120 /^\/[a-z0-9\-/:]*$/,
    appVersion: string /^v\d+\.\d+$/ | null,
    error?: { kind: supportErrorKind, code?: /^[A-Z][A-Z0-9_]{0,63}$/ }
  }
}
```

- `.strict()` en todos los niveles. `browser` lo agrega el servidor desde la sesión.
- Respuesta: `SupportMessage`.
- Errores: `IDEMPOTENCY_KEY_REQUIRED` 400, `VALIDATION_ERROR` 400,
  `SUPPORT_MESSAGE_LIMIT_REACHED` 429 `{ details: { retryAt: ISO } }`,
  `IDEMPOTENCY_KEY_REUSED`/`IDEMPOTENCY_IN_PROGRESS` 409.

## GET `/support/messages`

- Los mensajes de la persona (`userId` = sesión), `createdAt desc`. Sin paginar (≤ 5 por día).
- Respuesta: `{ items: SupportMessage[] }`.

## DELETE `/support/messages/:id`

- `:id` `rowId`. Ayuda → borra; Producto → `userId = null`. 204.
- Ajeno, inexistente o ya eliminado → `SUPPORT_MESSAGE_NOT_FOUND` 404 (forma (a)).

## Correo al equipo (no HTTP)

- `kind: "support-message"`, a `SUPPORT_INBOX` (vacío = contacto@mifik.cl), `replyTo` = correo
  confirmado de la persona si existe. Asunto `[mifik · <Tipo>] <asunto>`. Cuerpo: tipo y clase,
  asunto, mensaje, datos técnicos incluidos, id del mensaje, nombre y correo de la persona (o "sin
  correo confirmado"). Nunca montos ni datos financieros (no los hay en el mensaje salvo que la
  persona los escriba).
