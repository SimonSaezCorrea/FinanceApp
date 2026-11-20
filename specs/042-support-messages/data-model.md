# Data model — 042

## Tabla `support-message` (modelo `SupportMessage`)

| Campo            | Tipo                                                | Notas                                                    |
| ---------------- | --------------------------------------------------- | -------------------------------------------------------- |
| `id`             | String `@id @default(uuid(7))`                      | Principio VIII                                           |
| `userId`         | String? FK → `User`, `onDelete: SetNull`, `@@index` | `null` = anónimo (Producto tras borrar cuenta o mensaje) |
| `type`           | `SupportMessageType`                                | SUPPORT · ADVICE · CHANGE_REQUEST · BUG_REPORT · OTHER   |
| `subject`        | String                                              | 1–120                                                    |
| `body`           | String                                              | 1–4.000                                                  |
| `status`         | `SupportMessageStatus` @default(RECEIVED)           | RECEIVED · IN_REVIEW · ANSWERED                          |
| `answeredAt`     | DateTime?                                           | puesto por trigger (R3)                                  |
| `section`        | String?                                             | ruta con `:id`, ≤120                                     |
| `appVersion`     | String?                                             | `v1.N`                                                   |
| `browser`        | String?                                             | `deviceLabel` de la sesión                               |
| `errorKind`      | `SupportErrorKind`?                                 | CRASH · SERVER · NOT_FOUND                               |
| `errorCode`      | String?                                             | `^[A-Z][A-Z0-9_]{0,63}$`                                 |
| `teamNotifiedAt` | DateTime?                                           | aviso enviado                                            |
| `notifyAttempts` | Int @default(0)                                     | intentos fallidos del aviso                              |
| `createdAt`      | DateTime @default(now())                            |                                                          |
| `updatedAt`      | DateTime @updatedAt                                 |                                                          |

Índices: `@@index([userId, createdAt])`, `@@index([status, answeredAt])`,
`@@index([teamNotifiedAt])`.

Sin columnas de identidad (nombre, correo, RUT, IP): el correo se lee del usuario al avisar.

### Trigger

`support_message_answered_at` `BEFORE UPDATE OF "status"`: NEW.status = 'ANSWERED' y
NEW."answeredAt" IS NULL → `now()`; NEW.status <> 'ANSWERED' → `NULL`.

## Clase (derivada, contrato)

`messageClass(type)`: BUG_REPORT, CHANGE_REQUEST, ADVICE → `PRODUCT`; SUPPORT, OTHER → `HELP`.

## Transiciones

```text
RECEIVED ──(equipo)──> IN_REVIEW ──(equipo)──> ANSWERED
    └──────────────(equipo)───────────────────────┘
HELP:    eliminar mensaje / eliminar cuenta / 6 meses ANSWERED  → borrado
PRODUCT: eliminar mensaje / eliminar cuenta                     → userId = null (permanece)
```

## Otras tablas tocadas

- `idempotency-record`: solo lectura nueva (`countRecentForOperation`, `oldestRecentForOperation`).
- `session`: solo lectura nueva (`deviceLabelOf`).
- `user`: sin columnas nuevas; `DeleteAccountHandler` llama al puerto de `support-message`.

## Migración

`20261119120000_support_messages` (solo expand): 3 enums, la tabla, índices, FK, trigger.
