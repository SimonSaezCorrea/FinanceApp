# Research — 042 Formulario de soporte y sugerencias

Cada decisión: **Decision / Rationale / Alternatives considered**.

## R1. Una tabla-dominio nueva `support-message`

- **Decision**: tabla `support-message` (`@@map("support-message")`), dominio
  `apps/api/src/domains/support-message/` con las cuatro capas, hoja `support-message.data.module.ts`
  y módulo de orquestación con su controller `/support/messages`. Es la tabla número 41 (el schema ya tiene 40: `movement-template`, de specs/037, faltaba en la cuenta de 39 de la documentación).
- **Rationale**: Principio VI (una tabla = un dominio, un solo adapter). El mensaje tiene ciclo de
  vida propio (estado, anonimización, borrado) que no pertenece a `user`.
- **Alternatives**: guardar solo en el correo (rechazado por el dueño: sin historial ni respaldo);
  meterlo en `user` (mezcla un agregado de identidad con contenido de soporte).

## R2. Clase derivada del tipo, nunca guardada

- **Decision**: `type` (`SupportMessageType`: SUPPORT, ADVICE, CHANGE_REQUEST, BUG_REPORT, OTHER) es
  la única columna; la clase (PRODUCT/HELP) la decide una función pura del contrato,
  `support.messageClass(type)`: BUG_REPORT, CHANGE_REQUEST, ADVICE → PRODUCT; SUPPORT, OTHER → HELP.
- **Rationale**: una sola fuente de verdad, usada por API (retención, borrado) y web (aviso FR-014).
  Guardar la clase permitiría que tipo y clase discrepen.
- **Alternatives**: columna `class` (redundante).

## R3. Estado y fecha de "Respondido" con un trigger

- **Decision**: `status` (`SupportMessageStatus`: RECEIVED, IN_REVIEW, ANSWERED, default RECEIVED) y
  `answeredAt` (nullable). Un trigger de Postgres `BEFORE UPDATE OF status` pone
  `answeredAt = now()` al pasar a ANSWERED (si estaba null) y `null` al salir de ANSWERED.
- **Rationale**: el equipo cambia el estado a mano en la base (no hay panel). Si `answeredAt`
  dependiera de que alguien lo escriba también a mano, el borrado a los 6 meses (FR-016) fallaría en
  silencio. Mismo recurso que el trigger de `storage-deletion` (security run-3).
- **Alternatives**: usar `updatedAt` (cualquier edición lo mueve); calcular por log (no existe).

## R4. Datos técnicos: columnas acotadas, validadas por formato

- **Decision**: columnas nullables `section`, `appVersion`, `browser`, `errorKind`, `errorCode`. El
  cliente envía `technical: { section, appVersion, error?: { kind, code? } } | null`:
  - `section` = la ruta de la app **sin** query ni hash y con cada UUID reemplazado por `:id`
    (`/accounts/:id`), ≤ 120, regex `^/[a-z0-9\-/:]*$`.
  - `appVersion` = `^v\d+\.\d+$` (la versión de Novedades que la app ya conoce).
  - `error.kind` ∈ `CRASH | SERVER | NOT_FOUND`; `error.code` = `^[A-Z][A-Z0-9_]{0,63}$`.
  - `browser` NO lo manda el cliente: el servidor copia el `deviceLabel` de la sesión actual
    ("Chrome · Windows", ya derivado del User-Agent al abrir la sesión, specs/023).
- **Rationale**: FR-005 (nunca datos financieros) se garantiza por construcción: ningún campo admite
  números de monto, texto libre ni parámetros; un UUID nunca sale (no identifica nada financiero,
  pero no aporta). El navegador del servidor coincide con lo que la persona ve en "Sesiones".
- **Alternatives**: un JSON libre de diagnóstico (no se puede garantizar FR-005); parsear el UA en el
  cliente (otra fuente que puede no coincidir con Sesiones).

## R4b. "Dónde ocurrió" como árbol (2026-11-20)

- **Decision**: la persona elige la parte de la app en un árbol (`apps/web/src/domains/support/lib/appAreas.ts`,
  `APP_AREAS`: pantallas y sus partes, p. ej. `accounts › detail › billing › pay`), abierto con
  "Cambiar" (`AreaPicker`, un `ResponsiveSurface` con `role="tree"`). El valor es el camino de claves
  (`/accounts/detail/billing/pay`), que ya cumple la regla del contrato para `section`: **sin cambio
  de API ni de base**. Arranca en la pantalla de origen (`areaForSection`: la ruta con `:id` → su
  nodo; lo desconocido → "Otra parte / no sé"). Etiquetas planas `support.areas.<claves unidas por _>`
  (un padre y sus hijos tienen cada uno la suya). El detalle del mensaje muestra la miga legible; el
  correo al equipo muestra el camino.
- **Rationale**: la ruta técnica no le dice nada a la persona y no distingue partes de una pantalla
  (pagar vs. editar fechas en Facturación), que es lo que más ayuda a reproducir un error.
- **Alternatives**: seguir con la ruta (rechazado por el dueño); un campo nuevo `area` en la API
  (innecesario: el camino cabe en `section`).

## R5. Idempotencia: forma (c) con `Idempotency-Key`

- **Decision**: `POST /support/messages` usa `BaseIdempotentCommandHandler`, operación
  `supportMessage.create`, 201. El mensaje y `complete()` en la misma `$transaction`.
- **Rationale**: Principio VII. Dos mensajes iguales pueden ser legítimos (dos errores parecidos), así
  que la identidad es la clave del cliente, no el contenido (descarta la forma (b)). FR-009.
- **Alternatives**: forma (b) con hash del contenido (bloquearía dos reportes iguales legítimos).

## R6. Límite de 5 en 24 h contado sobre las reservas de idempotencia

- **Decision**: dentro de la transacción del efecto, `IdempotencyRecordRepositoryPort
.countRecentForOperation(tx, userId, "supportMessage.create", now − 24 h)` (nuevo método, cuenta
  `IN_FLIGHT` + `COMPLETED`). Si pasa de 5 (la propia reserva ya está incluida) → `SupportMessageLimitError`
  (`SUPPORT_MESSAGE_LIMIT_REACHED`, 429, `details.retryAt` = la reserva más antigua de la ventana + 24 h).
  El fallo libera la reserva (comportamiento de la base), así que un rechazo no consume cupo.
- **Rationale**:
  - Un reintento con la misma clave es UNA reserva → no cuenta dos veces (FR-009, US4-3).
  - Borrar un mensaje (FR-020) no borra la reserva → no devuelve cupo, sin columna extra.
  - La reserva propia se confirma antes de contar, así dos envíos simultáneos se ven entre sí: el
    peor caso rechaza de más, nunca acepta un sexto.
  - Persiste entre reinicios y entre contenedores (el limitador en memoria `rate-limit.ts` no).
  - La retención de las reservas es exactamente 24 h (`IDEMPOTENCY_RETENTION_HOURS`) y la purga borra
    solo las vencidas: la ventana siempre está completa. Un test lo fija; si la retención baja, falla.
- **Alternatives**: contar filas de `support-message` (borrar uno devolvería cupo, y los anonimizados
  dejarían de contar); `@RateLimit` en memoria (se pierde en cada deploy y no es "24 horas").

## R7. Aviso al equipo después del commit, con reintento

- **Decision**: el handler publica `SupportMessageCreatedEvent`; un listener renderiza
  `infra/email/templates/support-message.ts` (siempre en español), lo envía a `SUPPORT_INBOX`
  (variable opcional, vacío = `contacto@mifik.cl`) con `replyTo` = correo **confirmado** de la persona
  (si no hay, sin `replyTo` y el cuerpo lo dice), y marca `teamNotifiedAt`. Un fallo suma
  `notifyAttempts` y se registra en el log. `MaintenanceCron` gana un paso que reintenta los no
  avisados (`teamNotifiedAt` null, `notifyAttempts < 5`, creados hace > 10 min) cuando el correo está
  disponible.
- **Rationale**: FR-007/FR-008: el mensaje se guarda antes y nunca depende del correo. Fuera de
  producción el correo está apagado: los mensajes quedan sin avisar y no se reintentan (el sender no
  está `available`).
- `OutgoingEmail` gana `replyTo?` y el `ResendEmailSender` lo prefiere al global. `EmailKind` gana
  `"support-message"`.
- **Alternatives**: enviar dentro de la transacción (un correo enviado y luego un rollback mentiría);
  sin reintento (un fallo de Resend perdería el aviso para siempre).

## R8. Borrar la cuenta y borrar un mensaje

- **Decision**: FK `userId` **nullable** con `onDelete: SetNull`. `DeleteAccountHandler`, en su
  misma `$transaction` y ANTES de borrar el usuario, llama
  `SupportMessageRepositoryPort.deleteHelpForUserWithTx(tx, userId)`; el cascade del `SetNull` deja
  los de Producto anónimos. El mensaje no guarda nombre, correo, RUT ni IP: tras el `SetNull` no queda
  nada que identifique a la persona. `DELETE /support/messages/:id` hace lo mismo para uno: Ayuda →
  `DELETE`; Producto → `userId = null`. Forma (a): un segundo intento responde
  `SUPPORT_MESSAGE_NOT_FOUND` (404), sin efecto.
- **Rationale**: FR-015/FR-020 con una sola regla. El correo para responder se lee del usuario al
  momento del aviso, nunca se copia a la fila.
- **Alternatives**: `onDelete: Cascade` + copiar los de Producto a otra tabla (dos tablas para lo mismo).

## R9. Retención de Ayuda: paso en `MaintenanceCron`

- **Decision**: `PurgeAnsweredHelpMessagesCommand` (`scope: "system"`) borra los de clase Ayuda con
  `answeredAt < now − 6 meses` (`SUPPORT_HELP_RETENTION_MONTHS = 6`).
- **Rationale**: FR-016; mismo patrón que los otros barridos, aislado de los demás pasos.

## R10. Lectura de otras tablas por puertos

- **Decision**: `support-message` compone tres puertos angostos de otras tablas, sin consultas
  cruzadas: `SESSION_DEVICE` (`SessionDevicePort.deviceLabelOf`, cuarto token sobre el mismo
  `PrismaSessionRepository`, como `SessionStatusPort`), `USER_CONTACT` (`UserContactPort.contactOf`:
  nombre y correo **confirmado**, sobre el mismo `PrismaUserRepository`, exportado por la hoja nueva
  `user.data.module.ts`) y `IDEMPOTENCY_RECORD_REPOSITORY` (`recentForOperationWithTx`, R6).
- **Rationale**: Principio VI. Agregar el método a `SessionRepositoryPort` habría roto ocho fakes en
  línea de otros tests; un puerto angosto es el precedente del repo (`SessionStepUpPort`,
  `SessionStatusPort`). `USER_REPOSITORY` solo existía dentro de `UserModule`.

## R11. Web: sección propia `/support`

- **Decision**: ruta `/support` (`domains/support/`), dos paneles por ancho propio como Novedades
  (lista "Mis mensajes" + formulario/detalle; una columna en el teléfono). Entradas:
  - Barra lateral: ítem "Ayuda y sugerencias" junto a Novedades; en el teléfono, dentro de "Más".
  - Perfil: una fila enlace en el grupo App ("Ayuda y sugerencias").
  - Errores: `ErrorState` (kinds `server`/`notFound`, no `connection`) y la pantalla de
    `RouteErrorBoundary` muestran "Reportar este error" con un `<a>` simple a
    `/support?nuevo=1&tipo=BUG_REPORT&origen=<kind>&codigo=<code>&seccion=<path>`. La ruta lee esos
    parámetros una vez y los borra de la barra (como `?nueva=1` en Cuentas). La pantalla de fallo solo
    lo muestra si hay sesión (sin ella, `/support` redirige al acceso igual que toda la app).
  - Los avisos emergentes (sonner) no cambian.
- `section` se calcula con `lib/sectionOf.ts` (ruta sin query/hash, UUID → `:id`); `appVersion` con la
  versión más nueva de `virtual:fik-release-versions`.
- **Rationale**: FR-001/FR-002 y las respuestas de clarify.

## R12. Privacidad

- **Decision**: política de privacidad (`packages/i18n/legal/privacy-policy.{es,en}.md`) §2 (qué
  datos), §3 (finalidad: responder y mejorar el producto), §4 (Resend ya es encargado), §5 (Ayuda:
  hasta eliminar el mensaje o la cuenta, o 6 meses después de respondida; Producto: sin vínculo con la
  persona tras eliminar la cuenta o el mensaje; base: interés legítimo en mejorar el producto, y se
  avisa al enviar que no incluya datos personales) y la copia del aviso en el buzón contacto@mifik.cl
  (contiene nombre y correo; el equipo la borra al responder o, a más tardar, a los 12 meses).
  `CURRENT_PRIVACY_POLICY_VERSION` = `2026-11-20`.
  "Descargar mis datos" agrega los mensajes (Excel: hoja "Mensajes de soporte"; JSON: `supportMessages`).
- **Rationale**: FR-017/FR-018, Ley 21.719.

## R13. Largos

- **Decision**: asunto 1–120, mensaje 1–4.000 (`SUPPORT_SUBJECT_MAX`, `SUPPORT_BODY_MAX`), trim,
  sin solo espacios. Cuerpo JSON muy por debajo del límite de 256 KB.
