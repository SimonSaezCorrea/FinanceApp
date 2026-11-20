# Tasks: Formulario de soporte y sugerencias en la app

**Input**: specs/042-support-messages/ (plan.md, spec.md, research.md, data-model.md,
contracts/support-messages.md, quickstart.md)

**Tests**: incluidos (convención del repo: unit + integración + e2e en el API, Testing Library en la web).

## Format: `[ID] [P?] [Story] Description`

---

## Phase 1: Setup

- [x] T001 Crear el módulo de contrato `packages/contracts/src/support/index.ts` con los enums `supportMessageType`, `supportMessageClass`, `supportMessageStatus`, `supportErrorKind`, la función pura `messageClass(type)` (BUG_REPORT/CHANGE_REQUEST/ADVICE → PRODUCT; SUPPORT/OTHER → HELP), las constantes `SUPPORT_SUBJECT_MAX=120`, `SUPPORT_BODY_MAX=4000`, `SUPPORT_DAILY_LIMIT=5`, `SUPPORT_HELP_RETENTION_MONTHS=6`, y los esquemas `createSupportMessageSchema` (strict, ver contracts/support-messages.md), `supportMessageSchema`, `listSupportMessagesResponseSchema`; exportarlo como `support` desde `packages/contracts/src/index.ts`
- [x] T002 [P] Tests del contrato en `packages/contracts/src/support/support.test.ts`: `messageClass` para los 5 tipos; `section` con query, mayúsculas o un UUID se rechaza; `appVersion` solo `v1.N`; `error.code` solo `^[A-Z][A-Z0-9_]{0,63}$`; claves extra rechazadas; asunto/mensaje vacíos, solo espacios o sobre el máximo rechazados
- [x] T003 [P] Agregar a `packages/i18n/src/es.json` y `en.json` (paridad): `nav.support`, `support.*` (título, tipos, clases, estados, formulario, aviso de Producto, datos técnicos, "Próximamente" de captura, confirmación con y sin correo confirmado, "Mis mensajes", vacío, eliminar y su confirmación por clase, "Reportar este error", límite con hora), `errors.SUPPORT_MESSAGE_LIMIT_REACHED`, `errors.SUPPORT_MESSAGE_NOT_FOUND`

---

## Phase 2: Foundational (bloquea todas las historias)

- [x] T004 Agregar a `apps/api/prisma/schema.prisma` los enums `SupportMessageType`, `SupportMessageStatus`, `SupportErrorKind` y el modelo `SupportMessage` (`map("support-message")`, campos e índices de data-model.md; `userId` nullable `onDelete: SetNull`; relación inversa en `User`)
- [x] T005 Escribir la migración `apps/api/prisma/migrations/20261119120000_support_messages/migration.sql` (enums, tabla, índices, FK SetNull) + función y trigger `support_message_answered_at` `BEFORE UPDATE OF "status"` (R3); regenerar el cliente Prisma y comprobar `prisma migrate diff` sin diferencias
- [x] T006 Crear el dominio `apps/api/src/domains/support-message/domain/`: `support-message.aggregate.ts` (`planCreation` con trim/validación, `messageClass`, `isHelp`), `errors.ts` (`SupportMessageLimitError` 429 con `details.retryAt`, `SupportMessageNotFoundError` 404), `events/support-message-created.event.ts`, `ports/support-message.repository.port.ts` (`createWithTx`, `listForUser`, `findOwned`, `deleteWithTx`/`anonymizeWithTx`, `deleteHelpForUserWithTx`, `purgeAnsweredHelpBefore`, `listPendingNotification`, `markNotified`, `recordNotifyFailure`)
- [x] T007 Implementar `apps/api/src/domains/support-message/infrastructure/prisma-support-message.repository.ts` (único adapter de la tabla; toda lectura/escritura por `userId` salvo las de sistema) y la hoja `support-message.data.module.ts`
- [x] T008 [P] Agregar a `IdempotencyRecordRepositoryPort` + adapter `countRecentForOperation(tx, userId, operation, since)` y `oldestRecentForOperation(tx, userId, operation, since)` (IN_FLIGHT + COMPLETED) en `apps/api/src/domains/idempotency-record/`
- [x] T009 [P] Agregar a `SessionRepositoryPort` + adapter `deviceLabelOf(userId, sessionId)` en `apps/api/src/domains/session/`
- [x] T010 [P] Correo: `OutgoingEmail.replyTo?` y `EmailKind` `"support-message"` en `apps/api/src/infra/email/email-sender.port.ts`; `ResendEmailSender` usa `email.replyTo ?? this.replyTo`; `EmailConfig.supportInbox` desde `SUPPORT_INBOX` (vacío = `contacto@mifik.cl`) en `email.config.ts`; `apps/api/.env.example` gana `SUPPORT_INBOX=` vacío con el ejemplo en el comentario
- [x] T011 [P] Plantilla `apps/api/src/infra/email/templates/support-message.ts` (`renderSupportMessage`: español, HTML + texto, todo escapado; asunto `[mifik · <Tipo>] <asunto>`; tipo, clase, mensaje, datos técnicos, id, nombre y correo de la persona o "sin correo confirmado") + test de la plantilla en `apps/api/test/unit/infra/email/support-message.template.spec.ts`
- [x] T012 [P] Fakes de los puertos nuevos en `apps/api/test/unit/support/fake-ports.ts`

**Checkpoint**: tabla, puertos y correo listos.

---

## Phase 3: User Story 1 - Escribir al equipo desde la app (P1) 🎯 MVP

**Goal**: enviar un mensaje con datos técnicos opcionales; queda guardado y avisa al equipo.

**Independent Test**: enviar un mensaje de cada tipo desde la barra lateral y Perfil; queda guardado y el correo (outbox en memoria) lleva datos técnicos y replyTo.

_Tests primero (Principio IV): deben fallar antes de implementar._

- [x] T013 [P] [US1] Unit del handler y del listener en `apps/api/test/unit/domains/support-message/` (sin datos técnicos guarda nulls; replyTo solo con correo confirmado; un fallo del sender no rompe y suma `notifyAttempts`)
- [x] T014 [P] [US1] e2e `apps/api/test/e2e/domains/support-message/create.http.spec.ts`: 201 con fila; mismo `Idempotency-Key` 10 veces seguidas → una fila (SC-005); sin clave → 400; cuerpo con clave extra o `section` con query → 400; correo capturado en `InMemoryEmailSender` con replyTo y sin montos
- [x] T015 [P] [US1] Tests web `apps/web/src/domains/support/components/SupportForm.test.tsx` (envío con y sin datos técnicos, captura deshabilitada, confirmación, el texto se conserva si el envío responde 401 o error) y del ítem de navegación

- [x] T016 [US1] `CreateSupportMessageCommand` + `CreateSupportMessageHandler` (`BaseIdempotentCommandHandler`, `supportMessage.create`, 201) en `apps/api/src/domains/support-message/application/commands/`: `browser` desde `deviceLabelOf` de la sesión; en una `$transaction`: crear la fila y `complete()`; publica `SupportMessageCreatedEvent` (el límite se agrega en US4)
- [x] T017 [US1] `NotifyTeamListener` en `application/listeners/notify-team.listener.ts`: lee nombre/correo confirmado/locale por `USER_REPOSITORY`, renderiza T011, envía a `supportInbox` con `replyTo` solo si el correo está confirmado, `markNotified` o `recordNotifyFailure` + log; nunca lanza; no hace nada si el sender no está `available`
- [x] T018 [US1] `application/support-message-dto.mapper.ts` (fila → `SupportMessage`, con `class` y `technical` null cuando todas las columnas lo son)
- [x] T019 [US1] Controller `presentation/support-messages.controller.ts` (`POST /support/messages`, `JwtAuthGuard`, `requireIdempotencyKey`, `ZodValidationPipe`) y `support-message.module.ts`; registrarlo en `apps/api/src/app.module.ts`
- [x] T020 [P] [US1] Web API y hook en `apps/web/src/domains/support/api/supportApi.ts` y `hooks/useSupportMessages.ts` (`useIdempotencyKey`, invalida la lista)
- [x] T021 [P] [US1] `apps/web/src/domains/support/lib/sectionOf.ts` (ruta sin query/hash, UUID → `:id`, minúsculas, ≤120) + `lib/appVersion.ts` (versión más nueva de `virtual:fik-release-versions`) con tests
- [x] T022 [US1] `components/SupportForm.tsx`: tipo, asunto (contador), mensaje (contador), recordatorio de no incluir números de cuenta/tarjeta, bloque "Datos técnicos" con lo que se envía (sección, versión, navegador de la sesión actual vía `GET /auth/sessions`) y casilla para no incluirlos, espacio de captura "Próximamente" deshabilitado, confirmación (con y sin correo confirmado); si el envío falla (sesión expirada, error, límite) el texto escrito se conserva en el formulario
- [x] T023 [US1] `routes/SupportRoute.tsx` en `/support` (dos paneles por ancho propio como `/whats-new`; formulario por defecto) + ruta y título en `apps/web/src/app/router.tsx`; ítem "Ayuda y sugerencias" en `apps/web/src/app/AppLayout.tsx` (sidebar junto a Novedades, rail, hoja "Más" del teléfono)
- [x] T024 [US1] Fila enlace "Ayuda y sugerencias" en Perfil (grupo App) en `apps/web/src/domains/profile/lib/profileSections.ts` y su navegación

**Checkpoint**: MVP — se puede escribir al equipo.

---

## Phase 4: User Story 2 - Seguir lo que envié (P2)

**Goal**: "Mis mensajes" con estado, detalle y eliminar.

**Independent Test**: dos mensajes, cambiar el estado de uno en la base; ambos en la lista con su estado; eliminar uno de Ayuda lo borra y uno de Producto lo deja anónimo.

_Tests primero (Principio IV): deben fallar antes de implementar._

- [x] T025 [P] [US2] Integración `apps/api/test/integration/domains/support-message/repository.integration.spec.ts`: el trigger pone y quita `answeredAt`; `listForUser` aísla por usuario; anonimizar deja `userId` null
- [x] T026 [P] [US2] e2e `apps/api/test/e2e/domains/support-message/list-remove.http.spec.ts`: aislamiento entre dos usuarios; eliminar Ayuda/Producto; segundo DELETE → 404
- [x] T027 [P] [US2] Tests web de lista, detalle y eliminar en `apps/web/src/domains/support/`

- [x] T028 [US2] `ListSupportMessagesQuery`/Handler (`GET /support/messages`, `createdAt desc`, solo `userId`) en `application/queries/` + ruta en el controller
- [x] T029 [US2] `RemoveSupportMessageCommand`/Handler (`DELETE /support/messages/:id`, `ZodParamsPipe` con `rowId`; Ayuda → `deleteWithTx`, Producto → `anonymizeWithTx`; ajeno/inexistente → `SUPPORT_MESSAGE_NOT_FOUND`) + ruta
- [x] T030 [US2] `components/SupportMessageList.tsx` (tipo, asunto, fecha, estado con badge; vacío que invita a escribir) y `SupportMessageDetail.tsx` (texto, datos técnicos, eliminar con `ConfirmModal` que explica el efecto por clase) integrados en `SupportRoute`

---

## Phase 5: User Story 3 - Reportar un error desde donde ocurre (P2)

**Goal**: "Reportar este error" en la pantalla de fallo y en bloques de error server/notFound.

**Independent Test**: bloque "no encontrado" y pantalla de fallo abren el formulario con Reporte de error, sección y código; un aviso emergente o error de conexión no lo ofrece.

_Tests primero (Principio IV): deben fallar antes de implementar._

- [x] T031 [P] [US3] Tests web: `states` (aparece/no aparece por kind), `RouteErrorBoundary`, y `SupportRoute` con los parámetros de error (incluye un código inválido ignorado)

- [x] T032 [US3] `apps/web/src/domains/support/lib/reportLink.ts`: arma `/support?nuevo=1&tipo=BUG_REPORT&origen=<CRASH|SERVER|NOT_FOUND>&codigo=<code>&seccion=<sectionOf>`; `SupportRoute` lee esos parámetros una vez (validados con los mismos regex del contrato), preselecciona tipo y datos técnicos, y los borra de la barra
- [x] T033 [US3] `apps/web/src/shared/ui/states.tsx`: `ErrorState` con kind `server`/`notFound` muestra un `<a>` "Reportar este error" (código del `ApiRequestError` si lo hay); `connection`/`unauthorized`/`empty` no
- [x] T034 [US3] `apps/web/src/app/RouteErrorBoundary.tsx`: en la pantalla de fallo (no en la de 404) el enlace con `origen=CRASH`, solo si hay sesión

---

## Phase 6: User Story 5 - Qué pasa con mis mensajes (P2)

**Goal**: retención por clase, borrado con la cuenta, privacidad y exportación.

**Independent Test**: eliminar una cuenta con mensajes de ambas clases; Ayuda borrados y Producto anónimos; un Ayuda respondido hace 7 meses se purga.

_Tests primero (Principio IV): deben fallar antes de implementar._

- [x] T035 [P] [US5] e2e `apps/api/test/e2e/domains/user/delete-account-support.http.spec.ts`: cuenta con Ayuda y Producto → tras eliminar, 0 Ayuda y Producto con `userId` null y sin datos de la persona
- [x] T036 [P] [US5] Integración de la purga y del reintento en `apps/api/test/integration/domains/support-message/maintenance.integration.spec.ts` (respondido hace 7 meses se borra; 5 meses o Producto se mantiene; reintento marca `teamNotifiedAt`)

- [x] T037 [US5] `apps/api/src/domains/user/application/commands/delete-account.handler.ts`: dentro de su `$transaction`, antes de `deleteWithTx`, `SUPPORT_MESSAGE_REPOSITORY.deleteHelpForUserWithTx`; importar la hoja en `user.module.ts`
- [x] T038 [US5] `PurgeAnsweredHelpMessagesCommand`/Handler (`scope: "system"`, `answeredAt < now − 6 meses`, solo clase Ayuda) y `NotifyPendingSupportMessagesCommand`/Handler (reintenta avisos pendientes, R7) en `application/commands/`; dos pasos aislados nuevos en `apps/api/src/infra/cron/maintenance.cron.ts`
- [x] T039 [US5] Aviso de Producto en `SupportForm` (solo con tipos de clase Producto, vía `support.messageClass`) + test
- [x] T040 [US5] "Descargar mis datos": `apps/web/src/domains/profile/lib/personalData.ts` agrega `supportMessages` (JSON) y la hoja "Mensajes de soporte" (Excel) + tests
- [x] T041 [US5] Política de privacidad `packages/i18n/legal/privacy-policy.{es,en}.md` (§2, §3 con la base: responder y, para Producto, interés legítimo en mejorar el producto sin vínculo con la persona; §4; §5 según R12, incluida la copia del aviso en el buzón contacto@mifik.cl y su retención) y `CURRENT_PRIVACY_POLICY_VERSION = "2026-11-19"` en `apps/api/src/domains/user/application/privacy-policy-version.ts`

---

## Phase 7: User Story 4 - Límite de envíos (P3)

**Goal**: 5 en 24 h, sin contar reintentos ni devolver cupo al borrar.

**Independent Test**: 5 envíos y un sexto → 429 con `retryAt`; borrar uno no libera cupo; un reintento con la misma clave no cuenta.

_Tests primero (Principio IV): deben fallar antes de implementar._

- [x] T042 [P] [US4] Test que fija `IDEMPOTENCY_RETENTION_HOURS >= 24` (si baja, el límite se rompería) en `apps/api/test/unit/domains/support-message/limit.spec.ts`
- [x] T043 [P] [US4] e2e `apps/api/test/e2e/domains/support-message/limit.http.spec.ts`: sexto → 429 `retryAt`; borrar uno y reintentar → sigue 429; reintento con la misma clave del quinto → replay sin 429; 6 envíos concurrentes → exactamente 5 filas como máximo

- [x] T044 [US4] En `CreateSupportMessageHandler`, dentro de la transacción: `countRecentForOperation` > `SUPPORT_DAILY_LIMIT` → `SupportMessageLimitError` con `retryAt = oldestRecentForOperation + 24 h`
- [x] T045 [US4] Web: el formulario muestra `errors.SUPPORT_MESSAGE_LIMIT_REACHED` con la hora local de `retryAt` y conserva el texto + test

---

## Phase 8: Polish & Cross-Cutting

- [ ] T046 [P] Novedades: registro `packages/release-notes/releases/<slug>/{es,en}.md` con los commits de la feature
- [x] T047 [P] Verificación: `pnpm typecheck`, lint de api/web, `pnpm format:check`, `pnpm check:boundaries`, `prisma migrate diff`, y las suites del quickstart
- [x] T048 Memory sync: `CLAUDE.md` (bullet del dominio `support-message`, 41 tablas-dominio [`movement-template` faltaba en la cuenta de 39], `SUPPORT_INBOX`, plan 042 implementado) y `.specify/memory/constitution.md` (Principio VI: 41 tablas; Sync Impact Report con la excepción de retención de Producto frente a la enmienda 2.6.4: sin vínculo con la persona, base declarada en la política; versión y fecha)

---

## Dependencies & Execution Order

- Setup (T001–T003) → Foundational (T004–T012) → US1 (MVP) → US2, US3, US5 (independientes entre sí; US2 web reutiliza `SupportRoute`) → US4 → Polish.
- Dentro de cada historia: primero sus tests (deben fallar, Principio IV), luego backend y web.
- T037 depende de T007 (puerto); T044 depende de T008 y T016.

## Parallel Examples

- Foundational: T008, T009, T010, T011, T012 en paralelo tras T007.
- US1: los tests T013–T015 en paralelo; después T020, T021 (web) en paralelo con T016–T019 (API).
- US5: T035, T036, T040, T041 en paralelo.

## Implementation Strategy

1. MVP = Setup + Foundational + US1 (escribir al equipo con aviso por correo).
2. Luego US2 (seguimiento), US3 (desde errores) y US5 (privacidad, obligatorio antes de publicar).
3. US4 (límite) antes de publicar en producción.
4. Polish y memory sync.
