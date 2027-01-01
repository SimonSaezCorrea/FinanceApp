# Pendientes del proyecto

Registro vivo, de todo el proyecto (no de una feature en particular), de todo lo que se ve/funciona
parcialmente en la UI pero **no tiene una implementación real** detrás todavía — o que es real solo
parcialmente. Nada de esto es un bug: son decisiones explícitas de alcance para no bloquear una
feature completa detrás de subsistemas grandes (billing, open banking, WebAuthn, etc.) que requieren
su propia spec. Ver Principio V / "No silent placeholders" en `.specify/memory/constitution.md`.

Cuando una feature nueva agregue un placeholder o una cobertura parcial, se agrega una sección acá
(no un archivo nuevo) — este documento es el registro único para todo el proyecto.

## Perfil de usuario (specs/008) — `Perfil.dc.html`

### 1. Verificación real de datos — el correo ya se verifica (specs/032); teléfono e identidad no

`AccountStatusSection` ya no existe (specs/029 lo reemplazó por el Resumen de Perfil). El **correo
sí se verifica de verdad** desde specs/032 (enlace por correo, `User.emailVerified`; el Resumen lo
cuenta como pendiente mientras no se confirme). Lo que sigue sin existir:

- Verificar el **teléfono** por SMS/OTP (no hay proveedor tipo Twilio integrado).
- Verificar la **identidad** contra un registro real (SII/Registro Civil u homólogo): el RUT solo se
  valida por su dígito verificador.

**Para hacerlo real**: un proveedor de SMS + `phoneVerifiedAt` con su flujo de código, y (opcional)
un proveedor de verificación de identidad de terceros.

### 2. ~~Foto de perfil~~ — descartada (2026-11-07)

El avatar son las iniciales (`getInitials`) y se queda así: subir una foto pedía almacenamiento de
objetos, `User.avatarUrl` y un endpoint de subida para algo que la app no necesita. Salió de la línea
"Próximamente" del Perfil, que también se retiró: lo que falta se anuncia en su propia sección
(hoy, "Notificaciones · Próximamente" en el grupo App del índice de Perfil, `PROFILE_COMING_SOON`).

### 3. Llave de acceso (Passkey / WebAuthn) — real desde specs/022, un solo camino queda fuera

Registro/login con passkey (con y sin escribir el email — discoverable/usernameless) está
implementado de punta a punta desde specs/022 (2026-09-18); ver `specs/022-passkey-login/` para el
diseño completo. **specs/025 (2026-09-19) cerró los otros dos gaps**: renombrar una llave ya
registrada (`PATCH /auth/me/passkeys/:id`, sin tocar `lastUsedAt`/`createdAt`) y la sugerencia
automática vía autocompletado del navegador (`navigator.credentials.get({mediation:"conditional"})`,
cableada al campo de email de login — feature-detectada con `PublicKeyCredential.
isConditionalMediationAvailable()`, así que en un navegador sin soporte no cambia nada; el botón
explícito sigue siendo el único camino garantizado). Ver `specs/025-passkey-management/` para el
diseño completo.

Lo que queda **explícitamente pendiente**:

- **Verificación de "attestation" del fabricante**: hecha en specs/041 (2026-11-05) con la política
  elegida por el dueño del producto: **informativa + bloquear comprometidos**. Se pide attestation
  `direct` sin exigirla; el catálogo FIDO MDS3 se baja y verifica a diario (`verifyMDSBlob` de
  `@simplewebauthn/server/helpers`) y se guarda en `authenticator-model`; una llave verificada muestra
  su modelo, un modelo comprometido no se registra y, si pasa a comprometido después, sus llaves dejan
  de servir, se cierran sus sesiones y se avisa por correo. Sin listas blancas propias. Queda
  pendiente, a propósito: **reconocer el gestor de una passkey sincronizada** (iCloud, Google, 1Password)
  por su AAGUID sin attestation, que no es una prueba del modelo y por eso no entra en "verificada".

### 3b. Verificación en dos pasos — completa desde specs/040 (2026-11-05)

specs/021 dejó MFA real por TOTP con códigos de recuperación y tres caminos fuera. specs/040 los
cerró los tres:

- **Regenerar códigos de recuperación** sin reactivar: `POST /auth/me/mfa/recovery-codes`, tras un
  step-up que se consume en la misma transacción.
- **"Recordar este dispositivo" por 30 días**: tabla `trusted-device` + cookie httpOnly
  `mfa_trusted` (solo su SHA-256 en la base), máx. 10 por cuenta, olvidados al cambiar/recuperar
  la contraseña, desactivar o cambiar el método y regenerar códigos.
- **Código de 6 dígitos por correo** como método alternativo a TOTP (tabla `mfa-code`, HMAC con
  llave derivada de `MFA_ENCRYPTION_KEY`, 10 min, un reenvío por minuto y 5 por hora), también para
  el step-up; cambiar de método exige step-up.

Sigue pendiente, a propósito:

- **SMS**: descartado (costo, SIM swapping). **WhatsApp** queda como canal futuro: el envío pasa
  por `MfaCodeSenderPort` y `MfaCodeChannel` ya prevé otro valor, así que sería otra
  implementación, no otro flujo.
- Pedir un **paso extra al reactivar un dispositivo recordado tras mucho tiempo sin uso**: hoy el
  vencimiento es fijo a 30 días desde que se recordó, sin importar el uso.

### 4. Sesiones y dispositivos — real desde specs/023 (2026-09-19), revocación por credencial cerrada por specs/024

Ya no es data de ejemplo. Cada login exitoso (password, con/sin MFA, o passkey) crea una fila
`Session` real, cuyo `id` viaja como claim `sid` en el access y el refresh token de ese login;
`JwtAuthGuard` verifica en cada request que esa sesión siga existiendo (revocación de inmediato, no
solo en el próximo refresh). `SecuritySection` lista las sesiones reales (`GET /auth/sessions`,
dispositivo/navegador derivado del User-Agent, país aproximado vía IPinfo si `IPINFO_TOKEN` está
configurado — ver el punto 4b, cerrado) y
"Cerrar"/"Cerrar todas" llaman de verdad a `DELETE /auth/sessions/:id`/
`POST /auth/sessions/revoke-others`. Cerrar una sesión estampa `closedAt` (se retiene 3 días, la
purga un cron diario) — ver la enmienda de `CLAUDE.md` que reemplazó el DELETE inmediato original.

**Cerrado por specs/024 (2026-09-19)**: cambiar la contraseña (`POST /auth/me/password`) o
desactivar la verificación en dos pasos (`POST /auth/me/mfa/disable`) ahora revocan automáticamente
todas las demás sesiones activas del usuario, dejando activa solo la que hizo el cambio — en la
MISMA transacción que el cambio de credencial (si la revocación falla, el cambio también se
revierte). La UI (`ChangePasswordDialog`/`DisableMfaModal`) advierte esto explícitamente ANTES de
confirmar, sin ningún aviso posterior. Ver `specs/024-revoke-sessions-on-change/` para el diseño
completo.

**Sigue pendiente, fuera de alcance de specs/024** (decisión explícita, no un hueco encontrado
después):

- ~~Correo avisando el cierre~~ — **resuelto por specs/032**: cambiar la contraseña o desactivar el
  segundo factor envía un aviso de seguridad al correo confirmado.
- **Notificación de "nuevo dispositivo"** al iniciar sesión — la infraestructura de correo ya existe
  (specs/032); falta decidir qué cuenta como "nuevo".
- **Límite de sesiones simultáneas** y **revocación automática por comportamiento sospechoso** —
  ambas son decisiones de producto propias (qué límite, qué cuenta como sospechoso) que no se
  asumieron en specs/023 ni en specs/024 (ver `specs/023-real-sessions/spec.md`, sección
  Assumptions).

### 4b. Geolocalización de sesiones: migrar de MaxMind (local) a IPinfo (API) con caché

**Cerrado por specs/026 (2026-09-19)**: `GeoIpLookup` resuelve país por **IPinfo Lite** (gratis e
ilimitada, licencia CC BY-SA 4.0 con atribución) cuando `IPINFO_TOKEN` está configurado, detrás de
una caché propia (`ip-geolocation-cache`, TTL de 60 días, purgada por un cron diario, mismo patrón
que `idempotency-record`) — una IP ya consultada por cualquier usuario nunca vuelve a golpear la API
externa. Ciudad **ya no se resuelve** para sesiones nuevas (Lite no la entrega — el trade-off
aceptado de esta migración); las sesiones ya guardadas con ciudad de MaxMind conservan su dato tal
cual, no se migran. Un fallo transitorio del proveedor (red, timeout, token inválido) nunca se
cachea, para que se autocorrija en el siguiente login en vez de quedar "envenenado" 60 días. Sin
`IPINFO_TOKEN` no hay país (la alternativa local con MaxMind/`GEOIP_DB_PATH` se eliminó el
2026-10-10). Nueva atribución visible en
Perfil → Seguridad, bajo la lista de sesiones (cumple la condición de la licencia CC BY-SA 4.0,
incluso con una futura sección de suscripción de pago en la app — la geolocalización es una función
de seguridad esencial, nunca parte de un plan pago). Ver `specs/026-ipinfo-geolocation/` para el
diseño completo.

**Resuelto por diseño en el despliegue a AWS (2026-10-10): la IP no se puede falsear saltándose
Cloudflare.** Con Railway, `TRUST_PROXY_HOPS=2` dejaba que quien llamara directo al origen falseara
su IP (y con ella la ubicación de "Sesiones y dispositivos"). En AWS (`deploy/`) el único proxy
frente al API es Caddy, que reemplaza `X-Forwarded-For` por el `CF-Connecting-IP` de Cloudflare
(`TRUST_PROXY_HOPS=1`), y nadie más que Cloudflare puede llegar a Caddy: el security group solo
abre el 443 a los rangos de Cloudflare (`deploy/aws/cloudflare-sg.sh`) y Caddy exige el certificado
de cliente de Cloudflare (Authenticated Origin Pulls). Si alguna de esas dos barreras se quitara,
**ninguna decisión de seguridad podría basarse en `req.ip`**.

### 5. Plan, uso y facturación — **sección retirada del Perfil (2026-09-25)**

Era un placeholder completo: usos fijos de ejemplo ("Cuentas 6/10", "Categorías personalizadas
8/15") que insinuaban límites que no existen, un "Pásate a Pro" con "Ver Pro" deshabilitado, un
método de pago de ejemplo ("Visa •••• 4242") y un historial de facturas sin nada detrás. Se **eliminó**
(`PlanBillingSection` y las claves `profile.billing.*`) porque el formato de cobro está sin decidir
(ver "Monetización — plan de pago") y la página de Precios ya dice "sin límites artificiales": mostrar
límites y un plan Pro de ejemplo contradecía eso. Queda el badge "Plan personal" del `ProfileCard`,
un texto fijo sin modelo de billing detrás.

**Para volver a tenerla**: cuando se decida el plan de pago — modelo `Plan`/`Subscription`,
integración con un proveedor de pagos, límites reales aplicados en cada dominio (si los hay) e
historial de facturas desde el proveedor. Recién entonces reconstruir la sección con datos reales.

### 6. Datos y privacidad (antes "Datos, conexiones y privacidad")

- **Bancos vinculados — retirado del Perfil (2026-09-25)**: era una lista de ejemplo fija ("Banco
  Estado"/"Falabella CMR") con switches locales que no llamaban a ningún banco y un "Vincular otro
  banco" deshabilitado. Se eliminó (y la sección perdió el "conexiones" de su título) porque la
  sincronización con bancos no existe y su formato —incluido si sería de pago— está sin decidir: ver
  "Monetización — plan de pago". No hay integración de open banking (tipo Plaid/Belvo); las cuentas se
  cargan siempre a mano. Si se implementa, esta vista se reconstruye con conexiones reales.
- ~~**Exportar movimientos**~~ — **resuelto (2026-10-15)**: Perfil → Datos y privacidad → "Descargar mis
  datos" entrega TODO (perfil, correos, consentimientos, sesiones, llaves y todos los registros
  financieros) en **Excel** (la plantilla prellenada, reimportable, más hojas de perfil) o **JSON**
  (cada registro tal como lo devuelve el API). Se arma en el navegador con los endpoints de la app,
  sin endpoint nuevo. La §6 de la política de privacidad lo dice (versión
  `2026-10-15`).
- ~~**Respaldo automático mensual**~~ — **descartado (2026-11-07)**: venía del prototipo de Perfil
  (specs/008) como un switch sin efecto. "Descargar mis datos" ya entrega una copia reimportable, y la
  protección contra fallas propias es el respaldo del servidor (RDS), no una copia por persona.

### 7. Personalización financiera — resuelto en specs/020 (2026-09-18)

La sección se redujo a los dos controles que aportan valor real, y ambos quedaron implementados de
verdad — no queda ningún placeholder aquí:

- **"Inicio del ciclo mensual" (`billingCycleStartDay`) y "Presupuesto mensual objetivo"
  (`monthlyBudgetTarget`/`budgetAlertThreshold`'s partner field) — eliminados por completo**: columna,
  campo de contrato, endpoint y UI. Nunca alimentaron ningún cálculo real y se descartó la idea, no
  solo la UI. `budgetAlertThreshold` en sí (sección Notificaciones, no "Personalización financiera")
  sigue existiendo sin efecto — ver el punto sobre Notificaciones más abajo.
- **"Redondeo para ahorro" — eliminado**: era 100% decorativo (estado local de React, ni se
  persistía).
- **"Monedas extra" (`extraCurrencies`) — implementado de verdad**: ahora acota el universo de
  monedas que ofrece cualquier selector de moneda de la app (crear/editar cuenta, tope de tarjeta en
  otra moneda, transacción, meta de ahorro, gasto recurrente, plan de cuotas, deuda) a
  `preferredCurrency + extraCurrencies` del usuario — colapsando a un valor estático (sin
  desplegable) cuando no hay monedas extra configuradas (`domains/reference/components/
CurrencyField.tsx` + `useAllowedCurrencies`). El backend bloquea con `CURRENCY_IN_USE` (409) quitar
  una moneda extra mientras algún registro del usuario la siga usando (8 puertos de solo lectura,
  uno por tabla con columna `currency`). Sigue **sin conversión de divisas en vivo** — nunca se
  muestra un monto convertido, solo se amplía qué monedas se pueden elegir.

### 8. "Ocultar saldos" — real, cobertura ampliada en specs/020 (2026-09-18)

Preferencia real y persistida (`User.hideBalances`); `MaskedAmount`
(`domains/profile/components/MaskedAmount.tsx`) enmascara el monto cuando está activo y ahora
soporta revelado temporal (clic/tap alterna, independiente por instancia). Cableado en:

- **Panel completo**: patrimonio neto y monto por moneda (`NetWorthCard.tsx`), flujo del mes
  (`MonthFlowCard.tsx`), tooltip de gasto por categoría (`CategoryDonut.tsx`), próximos pagos
  (`UpcomingPaymentsCard.tsx`).
- Tarjetas visuales de cuenta: saldo, cupo usado/límite (`AccountVisualCard.tsx`, usado en Panel/
  Wallet, y `AccountCard.tsx`, el componente distinto que usa la vista "Cuentas" — se pasó por alto
  en la primera pasada de specs/020 y se corrigió después).
- Vista "Cuentas": el resumen superior (patrimonio total, activos, deuda tarjetas —
  `AccountsSummary.tsx`) y el valor aproximado en moneda principal de cada tarjeta (`AccountCard.tsx`).
- Detalle de cuenta: saldo actual (`AccountDetailRoute.tsx`).
- **Ahorros completo**: total ahorrado, ritmo, faltante, ahorro libre (`SavingsTotalCard.tsx`), monto
  ahorrado/objetivo por meta (`SavingsGoalRow.tsx`, `SavingsGoalTable.tsx`), próximos vencimientos y
  mejor ritmo (`SavingsInsightsRail.tsx`), total por grupo (`SavingsGroupHeader.tsx`), línea de estado
  de una meta (`SavingsGoalStatusLine.tsx`).

**Deliberadamente NO cableado** (alcance acotado a propósito, no una omisión): Movimientos, Deudas,
Recurrentes, Cuotas/Facturación — esas vistas siempre muestran montos reales, sin importar el estado
del switch (un test de regresión basado en escaneo de código,
`MaskedAmount.scope.test.ts`, falla si algún archivo de esos 4 dominios llega a importar
`MaskedAmount`).

### 9. Verificación manual

Lo anterior (specs/008) fue verificado en su forma original — ver `specs/008-user-profile/` para el
detalle de spec/plan/tasks. La revisión de specs/020 se verificó con la suite automatizada completa
(unit/integration/e2e de `apps/api`, unit de `apps/web`, typecheck y `check:boundaries` en ambos
paquetes) — sin verificación visual en navegador real, ya que este entorno no cuenta con herramienta
de automatización de navegador.

## Cuentas — facturación de crédito (períodos dinámicos + generación automática)

### 0. Configuración del ciclo de facturación — retirada de la UI (2026-10-06), pendiente de investigación

La configuración de facturación de una tarjeta de crédito (día/días hábiles de generación, su tipo de
ciclo, fecha de pago y su tipo, método de pago) **se sacó de la app** porque modelar bien los ciclos
de cada emisor requiere investigación más profunda. Se eliminaron: la pestaña "Facturación" de
`AccountForm`, `BillingSettingsModal`, el aviso "facturación sin configurar" junto al nombre de la
cuenta y en `AccountCreateModal`, y la línea "Factura el día N" de `AccountCard`. El "% de pago
mínimo" se conservó y pasó a "Más detalles" del formulario de la cuenta. También se eliminó el
**cron diario** de generación automática (`billing-generation.cron.ts`,
`GenerateAllDueStatementsCommand`/Handler, `BankAccountRepositoryPort.listDueForBilling`,
`BillingSettingsRepositoryPort.accountIdsWithCycleDay`): nada se cierra solo.

En su lugar, **"Generar facturación" pide las tres fechas del estado de cuenta del banco** — inicio,
cierre y fecha de pago (`POST /accounts/:id/generate-statements` con `accounts.generateStatementSchema`).
El inicio se propone como el día siguiente al cierre de la facturación anterior
(`accounts.suggestedPeriodStart`). La fecha de pago queda guardada en la nueva columna
`CreditStatement.dueDate`.

**Lo que sigue en la base sin uso desde la UI**: las columnas de `BillingSettings`
(`billingCycleDay`, `cycleType`, `paymentDueDay`, `paymentDueCycleType`, `paymentMethod`), los
campos del contrato que las exponen, y `billing-cycle.ts` (`nextBoundaryAfter`/`paymentDueDate`),
que solo sirven de respaldo para mostrar `nextClosingDate`/`dueDate` de cuentas configuradas antes.
**Para retomarlo**: investigar los ciclos reales por emisor (días hábiles vs día fijo, feriados,
cómo se corre el cierre), y decidir si la app propone las fechas en el panel de generación o vuelve
a cerrar sola.

### 0b. Abono a la siguiente facturación (2027-01-01) — lo que quedó fuera

- Si el abono supera todo lo que se gastó en la siguiente facturación, esa queda en 0 y el excedente
  no pasa a la subsiguiente (el cupo usado sí queda correcto, como saldo a favor).
- La plantilla de importación exporta los prepagos como traspasos: un abono que aún espera a la
  siguiente facturación vuelve como traspaso del período de su fecha.
- Solo en la moneda de la cuenta (`PREPAYMENT_TARGET_NOT_ALLOWED` en otra).

### 1. Fecha de pago de la facturación (`paymentDueDay`) — implementada (días hábiles y día del mes, independiente de la generación), 2026-08-29

`BillingSettings.paymentDueDay` dejó de ser una columna reservada: es la cuenta (según
`paymentDueCycleType`, días hábiles o día del mes) desde el cierre de un período en que vence su
pago — p.ej. BCI real: 22 de julio cierra → 10 días hábiles → 5 de agosto vence, y el mismo período
que cerró el 22 de julio genera el siguiente cierre 20 días hábiles después (20 de agosto), desde
donde corre el mismo reloj para su propio vencimiento. `BillingSettings.paymentDueCycleType`
(`BUSINESS_DAY` por defecto o `CALENDAR_DAY`) es **independiente** de `cycleType` (generación): un
emisor puede generar en un día fijo del mes y aun así deber el pago N días hábiles después, o
viceversa — no están acoplados. Se computa en `billing-settings/domain/billing-cycle.ts`'s
`paymentDueDate(closedAt, paymentDueDay, paymentDueCycleType)` (BUSINESS_DAY llama a
`addBusinessDays`; CALENDAR_DAY reutiliza el mismo "primer día-del-mes estrictamente posterior" que
`nextBoundaryAfter`, vía el helper compartido `nextCalendarDayAfter`) y se expone como
`CreditStatement.dueDate` (null mientras el período sigue OPEN, o si la cuenta no tiene
`paymentDueDay` configurado) — mostrado en `BillingSection` para cada período no liquidado. Editable
en `AccountForm`/`BillingSettingsModal`, cada uno con su propio Segmented días-hábiles/día-del-mes
independiente del de generación. **Sigue sin existir ninguna EJECUCIÓN de pago automático en esa
fecha** — `dueDate` es solo informativo (para que el usuario sepa cuándo pagar manualmente); ver el
punto 2 para lo que falta de verdad para `paymentMethod: AUTOMATIC`.

### 2. `paymentMethod: AUTOMATIC` — bloqueado en la UI, sin efecto funcional

`BillingSettings.paymentMethod` (`MANUAL` por defecto, o `AUTOMATIC`) vive en la tabla separada
`BillingSettings`. La opción "Automático" sigue **deshabilitada** en el control Segmented tanto en
`AccountForm` como en `BillingSettingsModal` (`shared/ui/segmented.tsx` soporta `disabled`/
`disabledReason` por opción) — el punto 1 (`paymentDueDay`) ya está resuelto, pero nada dispara
todavía un pago en esa fecha: la generación automática (cron, ver más abajo) solo CIERRA una
facturación, nunca la paga — pagar siempre requiere elegir manualmente una cuenta bancaria vía
`POST /accounts/:id/credit-statements/:statementId/pay`.

**Para hacerlo real**: habilitar la opción en el Segmented, y agregar lógica que, al llegar `dueDate`
(ya calculada, punto 1), pague automáticamente eligiendo alguna cuenta
por defecto para las facturaciones con `paymentMethod: AUTOMATIC`.

### 3. Generación automática de facturación — cron diario + botón manual (**retirado 2026-10-06**, ver punto 0)

`BillingSettings.cycleType` (`BUSINESS_DAY`, el default para cuentas nuevas, o `CALENDAR_DAY`) decide
cómo se cuenta `billingCycleDay`: BUSINESS_DAY cuenta días hábiles chilenos (sin sábados, domingos ni
feriados legales, vía `date-holidays`) desde el cierre del período anterior — el comportamiento real
de la mayoría de los emisores (p.ej. BCI: 20 días hábiles); CALENDAR_DAY es el comportamiento
original (un día fijo del mes), conservado para cuentas ya configuradas así. Ambos calculan el mismo
boundary de cierre (`billing-settings/domain/billing-cycle.ts`'s `nextBoundaryAfter`), solo cambia
cómo se cuenta.

La generación cierra la facturación `OPEN` de una cuenta una vez que pasa su `billingCycleDay`,
sujeto a elegibilidad (cuenta y tarjeta activas, vía las `BillingEligibilityStrategy` de
`domains/accounts/domain/`; la lógica vive en
`domains/accounts/application/commands/generate-statements.handler.ts` desde la migración a DDD +
CQRS de specs/009 — el viejo `billing-generation.service.ts` ya no existe) y a que haya habido uso (si nunca se abrió una facturación, no hay nada que
cerrar). Dos disparadores comparten esta misma lógica:

- **Cron diario** (`src/infra/cron/billing-generation.cron.ts`, `@nestjs/schedule`,
  `EVERY_DAY_AT_3AM`) — recorre TODAS las cuentas de TODOS los usuarios con `billingCycleDay`
  configurado (`GenerateAllDueStatementsCommand`, `scope: "system"`).
- **Botón manual** "Generar facturación" en la pestaña Facturación (`POST
/accounts/:id/generate-statements`) — mismo código (`GenerateStatementsCommand`), por si el cron no ha
  corrido todavía o se quiere forzar antes de tiempo.

**Limitación conocida**: si el cron estuvo caído mucho tiempo (varios `billingCycleDay` vencidos sin
cerrar), no se retro-particiona en varios períodos — se cierra un solo boundary (el más reciente
vencido) con todo lo acumulado desde la última vez. No es un problema esperado en producción normal
(el cron corre a diario), solo si el proceso backend estuvo apagado por semanas.

### 4. ~~Topes propios de tarjeta (`CardLimit.used`) — no migrados al modelo de facturación~~ — resuelto por diseño (2026-09-27, limpieza 2026-10-14)

Este punto describía el modelo viejo, donde el tope propio de una tarjeta adicional era un cupo
aparte. **Desde el 2026-09-27** el tope propio en la moneda de la cuenta es un **sub-tope dentro del
cupo del titular**: cada compra de la adicional sube el `creditUsed` de la cuenta y entra en la
**misma facturación**, que se paga entera desde la cuenta (nunca por tarjeta, porque es un solo
monto para el titular). El uso del sub-tope cuenta lo que la tarjeta todavía debe — sus cargos que
no están en una facturación pagada (`STILL_OWED`) —, así que pagar la facturación de la cuenta
también libera el sub-tope. No falta una facturación ni un botón de pago por tarjeta: no deben
existir.

**Limpieza 2026-10-14**: ese uso se seguía recortando además al "ciclo actual"
(`currentCycleStart`) cuando la cuenta tenía un día de facturación de la configuración vieja; un
cargo de un período cerrado y sin pagar quedaba fuera y la tarjeta mostraba más disponible del real.
Se quitó el recorte (`sumsForCard`/`sumsByCard` ya no reciben `since`; `currentCycleStart` se
eliminó): manda solo la regla de "no pagado". En otra moneda (el tope USD de una tarjeta CLP) los
cargos y sus pagos se netean sin ventana de tiempo, como ya pasaba sin día configurado.

### 4b. `Card.ownUsed` — la PRINCIPAL absorbe el residuo, las tarjetas siempre suman `creditUsed` (fix, 2026-08-23)

`ownUsed` (y `CardLimit.used`, misma consulta) sumaba TODO movimiento de la tarjeta desde siempre,
sin importar si la facturación que lo cobraba ya se había pagado — por eso el uso mostrado por
tarjeta podía superar por mucho el cupo usado de la cuenta (`creditUsed`), que sí se decrementa al
pagar. `sumsByCard` ahora excluye los movimientos cuya facturación ya tiene `paidAt` (esa deuda ya
salió del pool) y la **compra** de un plan de cuotas CREDIT (`installmentPlanId` seteado, que
contaría dos veces contra el seguimiento por cuota); `account-dto.mapper.ts` suma de vuelta el
`remainingAmount` de cada plan CREDIT de la tarjeta que lo tiene.

Ese primer intento seguía dejando huérfana cualquier deuda que no fuera "la tarjeta X gastó Y": el
arrastre de una facturación pagada en parte (`CreditStatement.carriedOverAmount`, una cifra del
PERÍODO, no de ninguna cuota — `InstallmentPayment.carriedOverAmount` de un plan CREDIT queda
siempre en `"0"` por diseño) y un cargo sin tarjeta (`financeCharge`, p. ej. intereses o comisión de
mantención — sin plástico por diseño, `CARD_NOT_ALLOWED` si se intenta). Ambos suben `creditUsed`
pero no tenían dónde aparecer entre las tarjetas — confirmado con datos reales el 2026-08-23 (una
diferencia exacta de 293.390 en la cuenta "Tarjeta CMR": 270.000 de arrastre + 23.390 de dos
movimientos sin tarjeta).

**Corregido para siempre, no documentado como límite**: la tarjeta PRINCIPAL de una cuenta
`CREDIT_CARD` no tiene ficha propia — su límite YA ES el límite de la cuenta (`creditLimit`/
`creditUsed`, nunca un `CardLimit` aparte). Su `ownUsed` ahora sigue la misma regla: es lo que sobra
del `creditUsed` de la cuenta una vez restado el `ownUsed` de cada tarjeta ADICIONAL
(`account-dto.mapper.ts`, `accountToDto`) — nunca su propia suma de movimientos. Como toda deuda de
la cuenta es "de alguna tarjeta adicional" o "de la principal" por definición, la suma de `ownUsed`
de todas las tarjetas de una cuenta **siempre** iguala `creditUsed`, sin excepción — el arrastre y
los cargos sin tarjeta caen automáticamente en la principal, que es justamente lo correcto: no
pertenecen a Camila ni a Sofía, y la cuenta y su tarjeta principal son, para efectos de cupo, la
misma cosa.

### 5. Creación de cuenta simplificada — `status`/`billingCycleDay`/`paymentMethod` solo post-creación

Desde esta pasada, `AccountCreateModal` ya no pide "Cuenta activa" (`status`), día de facturación
(`billingCycleDay`) ni método de pago (`paymentMethod`) — toda cuenta nueva se crea `ACTIVE`, sin
día de facturación configurado y en modalidad `MANUAL`. Estos tres campos siguen editables después
vía `AccountForm` (o el botón dedicado de activar/desactivar en `AccountDetailRoute`). No es un
placeholder — es una decisión de UX para simplificar el alta; no requiere ninguna implementación
adicional.

## Cupos por moneda y tarjeta principal (specs/039, 2026-11-01)

### 1. Migración de contracción pendiente

La migración `account_credit_limits` solo agrega: copia los topes en otra moneda a
`account-credit-limit` (principal + adicionales sumados) pero **no borra** las filas `card-limit`
en otra moneda de las tarjetas principales, porque el código anterior las lee durante el minuto de
despliegue. El código nuevo las ignora. En una entrega posterior: migración que las borre, y quitar
el espejo de solo lectura `primary.limits` del DTO (marcado `@deprecated` en el contrato) una vez que
ningún cliente lo lea.

### 2. La plantilla no cruza el sub-tope de una adicional con el cupo de la cuenta

Al reproducir el historial de la plantilla, un cargo en otra moneda con una adicional que tiene
sub-tope se valida contra ese sub-tope, no también contra el cupo de la cuenta en esa moneda (el
planificador sigue el uso por tarjeta). Los saldos que quedan escritos son correctos —el uso se deriva
de los movimientos—; solo la validación de ese caso es más laxa que la de un movimiento a mano.

### 3. Un plan en cuotas en otra moneda queda contando entero

Igual que antes de la spec 039: la compra de un plan con tarjeta de crédito en USD no queda en ninguna
facturación, así que sigue contando en el uso del cupo USD aunque sus cuotas se paguen. Raro en la
práctica; se resuelve cuando las cuotas en otra moneda se modelen.

## Movimientos (Transacciones)

### 1. Plantillas de movimientos — resuelto (specs/037, 2026-10-25)

Implementado: tabla-dominio `movement-template` (`GET/POST /movement-templates`, `PUT/DELETE
/movement-templates/:id`), pantalla "Plantillas" (`/templates`, grupo Configuración) y, en el
formulario de nuevo movimiento, "Usar plantilla" (solo prellena) y "Guardar como plantilla". Gratis,
máximo 50 por persona. Queda fuera, a propósito: plantillas de traspaso o prepago, adjuntos en una
plantilla, registrar con un toque sin abrir el formulario y usar plantillas desde la importación.

### 2. Categorías personalizadas (creadas por el usuario)

**Desde 2026-09-25 las categorías SÍ son una entidad propia**, pero **global**: la tabla `category`
tiene un catálogo único, sembrado y de solo lectura, igual para todos los usuarios (28 filas: 23
elegibles + 5 de sistema que asigna el servidor, como "Ahorro" o "Pago facturación").
`Transaction`/`InstallmentPlan`/`RecurringExpense` guardan un `categoryId` (FK, `SetNull`) y el nombre
visible sale de i18n (`categories.<CODE>`) en la web. Un usuario nuevo ya ve todas las categorías
desde el primer movimiento: el selector dejó de depender de su historial.

**Hecho el 2026-12-13 (specs/044)**: cada persona crea, edita y elimina sus categorías propias (nombre,
ícono de un set fijo y tipo gastos/ingresos/ambos; tope 30), en la sección «Categorías» y con «+ Nueva
categoría» en los selectores. Ver el bullet "Custom categories" de `CLAUDE.md`.

**Lo que queda pendiente, a propósito**:

- color propio, renombrar u ocultar las del catálogo, y **fusionar** categorías (hoy se elimina una
  reasignando lo que usaba a otra, que cubre el mismo caso);
- la guía de uso de «Categorías» con capturas (`@finance/help`; hoy `/categories` está en `HELP_EXCLUDED_NAV`);
- conectar el tope de 30 con "Monetización — plan de pago" si algún día hay planes;
- crear las categorías nuevas de una plantilla Excel de forma atómica con la importación (hoy se crean justo
  antes de confirmar, desde la web).

## Movimientos — traspasos, comprobantes y paneles (specs/010)

### 3. Comprobantes sin almacenamiento configurado

Los adjuntos (`transaction-attachment`, dominio 22) guardan el archivo en un bucket S3-compatible
detrás de `ObjectStoragePort`. **Sin `S3_BUCKET` ni credenciales el `S3ObjectStorageAdapter` queda
inerte**: `isConfigured()` es `false` y subir, firmar URL o borrar responden `503
ATTACHMENTS_UNAVAILABLE` (el listado sigue funcionando y devuelve lo que haya en la tabla, así que el
panel nunca se rompe). Es la decisión explícita de la spec ("falla y ya", sin bandera de capacidad).

**En la UI el botón está bloqueado**: mientras no exista bucket, "Elegir archivo" se muestra
deshabilitado con el texto **"Próximamente"** (y su explicación como tooltip), porque ofrecer el
selector solo produciría un `503` que el usuario no puede resolver. El interruptor es la constante
`ATTACHMENT_UPLOAD_ENABLED` en `apps/web/src/domains/transactions/components/AttachmentsSection.tsx`:
ponerla en `true` reactiva la subida completa (el listado, la apertura por URL firmada y el borrado ya
están implementados y no dependen de ella). El backend está completo y probado de punta a punta.

**Para hacerlo real**: aprovisionar un bucket (AWS S3, MinIO, R2 o Backblaze), completar las seis
variables de `apps/api/.env.example` (`S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`,
`S3_SECRET_ACCESS_KEY`, `S3_FORCE_PATH_STYLE`). No hace falta ningún cambio de código.

**Limitación conocida asociada**: el borrado del OBJETO ocurre después de la transacción de base de
datos; si el bucket falla en ese momento el archivo queda huérfano y solo se registra en el log
(`orphaned object left in the bucket: <key>`). No existe todavía un job de limpieza que reconcilie
claves huérfanas contra la tabla.

### 4. Atributos de tarjeta — titular y red ya se usan (2026-11-07); virtual sigue descriptivo

`CardAccount.isAdditional` + `cardholderName` y `network` dejaron de ser solo datos (card ClickUp
17tgmdxnu9b): el bloque "En qué se fue" del Panel tiene un selector **Categoría · Cuenta · Titular**
(`SpendBreakdown`; gasto del mes por titular con `expensesByHolder` en `dashboard/lib/metrics.ts`,
"Titular" solo cuando alguien además del dueño gastó con una adicional), el detalle
de un movimiento hecho con una adicional muestra su **Titular**, y la tarjeta visual
(`AccountVisualCard`) imprime la **red** y, en una adicional, el nombre de su titular en vez del del
dueño. La regla de quién es dueño del gasto vive en `accounts/lib/cardHolder.ts`'s `cardHolderOf`.

Lo que queda: `isVirtual` no cambia nada; ninguna regla de negocio depende de estos atributos (una
adicional no tiene tope ni consolidación propios por titular); el corte por titular es solo del
Panel (moneda principal) — `GET /transactions/summary` y los filtros de Movimientos no agrupan ni
filtran por titular.

### 5. Un solo país en el catálogo (decisión de MVP, no un hueco)

Desde el 2026-08-15 el seed tiene **solo Chile** (58 instituciones) y **tres monedas** (CLP, USD,
CLF/UF) — ver `docs/MVP.md`. Antes había 6 países sembrados, pero cuatro devolvían cero
instituciones y Argentina estaba a medias, así que el selector de país ofrecía mercados vacíos.

**El modelo sigue siendo multi-país** y no se tocó: FK `Country`, filtro `GET /institutions?country=`,
`accountNumberFormat`/`isValidCbu`/`usesAccountAlias` con sus tests, e `InstitutionKind.PAYMENT_PROVIDER`
(la figura de las SEDPE colombianas, las EEDE peruanas y las EMPE paraguayas; hoy la usa Fintual
Prepago). Lo acotado es la data.

**Para volver a expandir**: `docs/CATALOGO_REGIONAL.md` conserva el catálogo argentino completo (9
bancos con su código de entidad BCRA + 4 PSP), los tipos de identificación por país, los enlaces
país↔moneda y las reglas de CBU/CVU/alias. Sembrar un país nuevo es leerlo del regulador
correspondiente, como se hizo con TPEEM/TCEEM/BCCOO (CMF).

### 5b. Los productos por institución están puestos por defecto, no verificados

`seedInstitutionAccountTypes` asigna los productos **por categoría** (banco ESTABLISHED → los cinco
productos retail; cooperativa → SAVINGS/SIGHT/CREDIT_CARD; emisor → PREPAID), no entidad por
entidad. El caso Fintual mostró que eso sobre-declara: tenía la licencia de prepago y **nunca emitió
tarjetas**, así que su fila pasó a `PAYMENT_PROVIDER` con la razón escrita en `notes` — una licencia
es un permiso, no un producto. Candidatos con el mismo síntoma, sin verificar todavía: **Fintoc**
(764, API de pagos B2B, no vende cuenta a personas — mismo caso que Pomelo), **Haulmer** (739) y
**SumUp Pay** (744) (prepago para comercios), **HSBC** (031), **Banco Internacional** (009) y **BTG
Pactual** (059) (banca corporativa/privada declarando los cinco productos retail), las cooperativas
chicas declarando `CREDIT_CARD`, y el `INVESTMENT` que se agregó a los 15 bancos por default de
categoría.

**Para hacerlo real**: verificar producto por producto contra los T&C de cada entidad y reemplazar
el default por una lista explícita, como ya se hace con `ISSUER_WITH_CREDIT`/`CREDIT_ONLY_CODES`.

### 6. `BankCategory` no filtra nada

`FinancialInstitution.category` (ESTABLISHED/FOREIGN_BRANCH/STATE) se guarda y se expone en el
contrato, pero **ningún endpoint filtra por ella y ningún componente la muestra**. Se conserva porque
es la taxonomía real del regulador chileno y porque agrupar el selector por ella (bancos /
sucursales extranjeras / emisores / cooperativas) es la mejora natural cuando el catálogo crezca.

### 7. Conversión de moneda — solo sugerencias editables desde la spec 030

Desde la spec 030 SÍ existe el valor diario del dólar observado y de la UF (`exchange-rate`, mindicador.cl),
pero la regla de fondo se mantiene: **ningún dominio compara ni valida montos de monedas distintas**, y
lo que se guarda es siempre lo que la persona confirmó. Los valores solo alimentan sugerencias (pesos de
un pago/prepago USD, pesos de un traspaso USD→CLP), el "≈ $" de las cuentas USD y el total estimado del
patrimonio. Los topes de tarjeta en otras monedas tampoco se cruzan contra el cupo de la cuenta.

Consecuencia concreta en tarjetas: un emisor real opera con **un solo cupo** y convierte la compra en
moneda extranjera contra él. Aquí los topes por moneda son independientes, así que el disponible que
muestra la app no coincide con el del banco cuando hay compras en otra moneda. `CardDetailPanel` lo
advierte en vez de simular la conversión.

**Lo que sigue pendiente**: un cupo único multi-moneda como el del emisor (hoy los topes son
independientes) y un patrimonio histórico convertido (la serie del Panel sigue siendo de la moneda
principal; el histórico de valores ya existe para hacerlo cuando se decida con qué tasa).

### 8. ~~"Saldo tras el movimiento" con cobertura parcial~~ — resuelto (2027-01-01)

El API devuelve `balanceAfter` por movimiento, así que se ve con cualquier filtro y con cuentas
mezcladas. Queda "—" solo en una cuenta de tarjeta de crédito (no tiene saldo, tiene cupo) y en un
movimiento sin cuenta.

### 9. Traspasos y agregados de terceros

La exclusión de traspasos de los agregados de ingreso/gasto está centralizada en el predicado
`EXCLUDE_TRANSFERS` (API, `transaction/application/queries/transaction-list-filter.ts`) y en
`excludeTransfers` (web, `domains/dashboard/lib/metrics.ts`). **Cualquier agregado nuevo de
ingreso/gasto debe aplicarlo**: al no cambiar el enum `TransactionType`, ninguna suma lo excluye por sí
sola.

### 10. Importar movimientos desde Excel/CSV — lo que quedó fuera

El botón "Importar" (detalle de cuenta → Movimientos) lee `.xlsx` y `.csv`, detecta columnas y aplica
los movimientos como si se hubieran creado a mano (saldo, cupo, reglas, todo o nada). Quedó fuera:

- **`.xls` antiguo (binario)**: no se lee. Hoy el usuario lo abre en Excel y lo guarda como `.xlsx`.
  Leerlo exige SheetJS desde su tarball oficial (la versión de npm está abandonada y con advisories
  `high` que botarían `pnpm audit`) — se descartó por decisión, se puede revisar.
- **Detección de duplicados**: reimportar el mismo archivo lo importa de nuevo. Se decidió importar
  todo (dos cafés iguales el mismo día existen); una marca de "posible duplicado" en la vista previa
  sería el paso siguiente si molesta.
- **Recordar el mapeo por banco**: cada importación vuelve a adivinar las columnas; guardar el mapeo
  confirmado por cuenta ahorraría pasos con el mismo banco.
- **Tarjeta de un gasto en cuenta de crédito**: si el archivo trae una columna de tarjeta, se
  reconoce por sus últimos 4 dígitos; si no, se usa la tarjeta por defecto elegida en el panel o, en
  una cuenta de crédito, la principal.
- **Categoría por fila en la vista previa**: hoy la categoría sale de una columna del archivo o de la
  categoría por defecto; no se puede corregir fila por fila antes de importar.

### 11. Campos personalizados (specs/036) — lo que quedó fuera

- **Límite del filtro por campo**: `transaction` no lee la tabla de valores (una tabla = un dominio),
  así que el filtro llega como una lista de ids (`id IN …` / `NOT IN …`). Postgres acepta ~65.535
  parámetros: con más de ~30.000 movimientos con valor en un mismo campo habría que pasar a una tabla
  temporal o a una excepción documentada. Hoy nadie se acerca.
- **Solo en movimientos**: cuotas, deudas, gastos fijos y metas no llevan campos.
- **Un campo a la vez** en el filtro de Movimientos, y solo en la pantalla principal: la pestaña
  Movimientos del detalle de una cuenta no tiene el filtro.
- **Sin campos obligatorios**, fórmulas, campos calculados ni reglas automáticas entre campos.
- **Valores por defecto solo en lo que crea la persona** (a mano, duplicado, traspaso, importación):
  los movimientos que el sistema genera (pago de facturación, cuota, deuda, aporte, el propio traspaso
  de "Transferir pendientes") nacen sin valor.
- **La importación de cartola** acepta `customFields` por fila en la API, pero el panel de mapeo de
  columnas todavía no ofrece mapear una columna a un campo propio; la plantilla oficial sí.
- **Editar los valores de un traspaso** se hace desde el detalle de cada lado, no desde el formulario
  de edición del traspaso.

## Inversiones

### 1. Seguimiento de inversiones — eliminado (2026-09-07), diseño congelado en spec 012

La tabla `investment`, su vista `/investments` y el caché de cotizaciones se **eliminaron** el
2026-09-07 (no se usaban). Hoy solo queda `AccountType.INVESTMENT` como tipo de cuenta, deshabilitado
al crear o editar ("Próximamente"). Nada de lo invertido entra al patrimonio neto más allá del saldo
de esa cuenta.

**Diseño ya acordado, congelado en `specs/012-investment-tracking/spec.md`** (estado _Deferred_): la
plata siempre vive en una cuenta, así que un depósito a plazo se abre con un traspaso desde la cuenta
de origen y se liquida devolviendo capital + el interés que el usuario lee de su cartola (**la app
nunca lo calcula**, igual que `financeCharge`); renovar es una sola acción que no toca ninguna cuenta;
una cuenta remunerada es una `BankAccount` con tasa declarada; y el patrimonio separa lo verificado
por movimientos de la línea **declarada por el usuario** = Σ(valor declarado − capital aportado).

**Qué falta decidir antes de implementar**: si una cuenta de inversión alberga un instrumento o
varios — en Fintual el usuario ve UNA cuenta con varios fondos adentro — y si esa cuenta la crea la
app al registrar el instrumento o la elige el usuario. Revivir el código borrado es desde el historial
de git.

### 2. Cotización en vivo de ETF

`EtfPriceCache` y la integración con Alpha Vantage (`ALPHA_VANTAGE_API_KEY`) siguen sin
implementarse. Mientras no existan, un ETF se valoriza por valor declarado como cualquier otro
instrumento — que es exactamente lo que asume la spec 012.

## Cuotas (specs/013, 014)

### 1. ~~Pagar una facturación no valida saldo prepago ni sobregiro~~ — resuelto (2026-10-15)

Pagar, prepagar y corregir el pago de una facturación ahora aplican a la cuenta de origen las mismas
reglas que pagar una cuota o cualquier gasto (`credit-statement/application/source-funds.ts`'s
`assertSourceCovers`): una cuenta prepago nunca queda en negativo (`PREPAID_INSUFFICIENT_BALANCE`) y
una cuenta con sobregiro declarado no pasa de su piso (`OVERDRAFT_LIMIT_EXCEEDED`). En otra moneda se
valida lo que sale de la cuenta (los pesos), no los dólares; una corrección que sube el pago se valida
contra el saldo como estaba antes de su propio cargo anterior. Alcanza también a las cuotas de planes
con tarjeta de crédito, que se liquidan con ese mismo pago.

### 2. La previsualización repite el paso de fechas del agregado

`schedulePreview` (web) llama a la MISMA `equalPrincipalSchedule` que el servidor —los montos no
pueden divergir—, pero el avance de fechas por frecuencia × intervalo está escrito dos veces: en
`InstallmentPlan.planCreation` y en `schedulePreview`. Son cuatro llamadas a `Date` y hoy no hay
paquete compartido donde vivan; la alternativa (pedirle el calendario al servidor en cada tecla) es
peor. Si el paso de fechas se complica (feriados, fin de mes), promoverlo a `@finance/money` antes de
tocarlo.

### 3. El plan no recuerda su tasa de interés

`aprPerPeriod` se usa al CREAR el plan (define el calendario y el cargo financiero) y no se guarda.
Editar un plan no puede mostrarla ni recalcular nada con ella, que es coherente con que el calendario
sea inmutable, pero significa que el interés de un plan ya creado sólo se deduce comparando la suma de
sus cuotas con su principal.

## Deudas

### 1. ~~El pago de una cuota no deja escribir el monto que llegó de verdad~~ (resuelto 2026-10-12)

**Resuelto**: el panel de pago propone lo que queda de la cuota y deja cambiarlo; lo que falte queda
pendiente en la deuda (`Debt.paidAmount`) y se sugiere en el próximo pago. También se puede cerrar una
deuda sin pago ("Dar por perdida" / "Condonada"), reversible. El caso de MACH de abajo ya estaba
liquidado y no se migra. Lo que sigue es el registro original.

#### Registro original (encontrado 2026-10-11)

`POST /debts/:id/register-payment` y `/settle` calculan el monto en el servidor
(`Debt.nextInstallmentAmount()` / `pendingAmount()`) y la app no permite cambiarlo. Con cuotas
iguales, la última absorbe el redondeo (64.990 en 3 = 21.663 + 21.663 + **21.664**), pero en la vida
real la otra persona suele pagar el mismo monto redondeado todas las veces (21.663). Resultado
real: la cuenta que recibió el pago quedó con **1 peso de más** (MACH, deuda "Compra zapatillas" de
Ximena Correa, cuota 3/3 del 06-10-2026), sin que el usuario pudiera evitarlo.

- **Arreglo puntual (manual):** editar ese ingreso en Movimientos de 21.664 a 21.663. Queda un
  detalle: `Debt.lastPaymentAmount` sigue en 21.664, así que "deshacer pago" devolvería un peso de
  más; no importa mientras no se deshaga (la deuda está liquidada).
- **Arreglo de fondo (pendiente):** que el panel de pago (`DebtPayPanel`) proponga el monto calculado
  pero permita cambiarlo, como ya hacen el pago de una cuota de compra (`PayInstallmentPanel`) y el de
  una facturación. Si pagan de menos, la diferencia queda pendiente en la deuda; si pagan de más, se
  descuenta de lo que falta, sin pasar de lo adeudado. El movimiento, el saldo de la cuenta y
  `lastPayment*` (lo que usa "deshacer pago") deben salir del mismo monto escrito. Toca el contrato
  (`payDebtSchema` con `amount` opcional), `Debt.registerPayment/settle`, sus handlers idempotentes y
  la app.

## Correos de cuenta y de seguridad (specs/032, 2026-10-11)

**Implementado**: verificación del correo al registrarse y al cambiarlo (registro de correos por
cuenta, `user-email`), recuperación de contraseña por RUT (enlace de 30 min, cierra todas las
sesiones, no salta el segundo factor) y avisos de seguridad (contraseña cambiada o recuperada, segundo
factor activado o desactivado, llave agregada o eliminada, correo cambiado — a la dirección anterior
— y cuenta eliminada), solo a direcciones confirmadas. Envío por Resend solo en producción
(`NODE_ENV=production` + `RESEND_API_KEY`); en cualquier otro caso no se envía nada y los endpoints
que dependen de un correo responden `503 EMAIL_UNAVAILABLE` (el resto funciona igual). Para probar
un envío real en local se invierte a mano la condición de `production` en `email.config.ts`.

**Queda fuera, por decisión** (no un hueco encontrado después):

- **Aviso de inicio de sesión desde un dispositivo nuevo.** La infraestructura ya existe; falta decidir
  qué cuenta como "nuevo" (navegador, país, IP) sin llenar de falsos positivos a quien usa varias
  redes.
- **Notificaciones financieras** (facturación por vencer, pagos próximos, el umbral de
  `budgetAlertThreshold`): exigen un cron por usuario y preferencias de envío.
- **Preferencias para silenciar correos** y **correos de marketing**: no existen.
- **Colas, reintentos y registro propio de envíos** (`email-log`): un envío que falla se registra en
  el log del API y no se reintenta; el aviso de "Confirma tu correo" ofrece reenviar.
- **Regenerar el enlace al vencer sin entrar a la app**: un enlace de verificación vencido se pide de
  nuevo desde el aviso o desde Perfil (con sesión); uno de recuperación, desde "¿Olvidaste tu
  contraseña?".
- **Cambiar de proveedor** (SES por volumen): un adaptador nuevo en `infra/email/senders/`.

## Deuda de conformidad con la constitución v2.0.0 (identificadores, idempotencia, aislamiento)

Esta sección es distinta al resto del documento. Las demás registran **UI que parece funcionar y no
funciona**; ésta registra **principios que parecen vigentes y todavía no lo están**. La enmienda
**v2.0.0** (2026-09-02) agregó los principios VII (Idempotencia) y VIII (Identificadores), reescribió
§II y endureció dos normas de arquitectura — todo a partir de una auditoría de solo lectura, sin tocar
código. En ese momento el código **no cumplía ninguno de los siete puntos de abajo**. **specs/015
(2026-09-03) cerró el punto 4 completo** (§VII, idempotencia) y **cerró una de las seis FK del punto 3**
(`savingsGoalId`, §II). **specs/016 (2026-09-04) cerró los puntos 1 y 2 completos** (§VIII,
identificadores) **y, extendiendo su alcance por decisión del dueño del producto, cerró también el
punto 3 completo** (las cinco FK restantes, §II). **specs/017 (2026-09-04) cerró los puntos 5 y 6
completos** (firma del cursor y opacidad de la storage key) — queda solo el 7, sin spec propia (es
un gap declarado, no una violación). Quien lea la constitución sin leer esto va a asumir que sigue
todo pendiente. Cada uno necesita su propia spec; ninguno es un arreglo de una línea.

Referencia completa con `file:line`: el Sync Impact Report de 2026-09-02 al tope de
`.specify/memory/constitution.md`.

### 1. Dos formatos de identificador en la misma columna (§VIII) — **cerrado por specs/016 (2026-09-04)**

Ya no hay ningún punto abierto acá. Antes de specs/016, las 24 tablas declaraban
`id String @id @default(cuid())` mientras 5 sitios de runtime acuñaban ids con `randomUUID()` (uuid v4)
— dos formatos en la misma columna, justo lo que §VIII prohíbe. Ahora:

- Las 24 tablas usan `@default(uuid(7))` — Prisma 7 lo genera en el cliente, sin depender de una
  función nativa de Postgres (funciona igual en el `postgres:16-alpine` de CI/dev).
- Los 5 sitios (`pay-credit-statement.handler.ts`, `pay-installment.handler.ts`,
  `create-installment-plan.handler.ts`, `create-transfer.handler.ts`, `upload-attachment.handler.ts`)
  pasaron a un helper compartido nuevo, `apps/api/src/infra/id/generate-row-id.ts` (paquete `uuid`,
  `v7()`) — necesario porque esos 5 casos necesitan el valor ANTES del insert (una referencia cruzada
  en la misma transacción, o un valor no-PK como `transferGroupId`), así que un default de schema solo
  no alcanza.
- Sin migración de datos (no hay producción): `pnpm db:reset` regeneró el dev con el formato unificado.

Detalle completo: `specs/016-unified-row-ids/{spec,plan,research,data-model}.md`.

### 2. Ningún parámetro de ruta valida formato (§VIII) — **cerrado por specs/016 (2026-09-04)**

Ya no hay ningún punto abierto acá tampoco. Antes de specs/016, los 13 schemas de path params y los
~62 campos id del contrato eran `z.string()`/`z.string().min(1)` pelados — cero validación de formato
en todo `packages/contracts/src`. Ahora:

- Un schema zod compartido nuevo, **`rowId`** (`packages/contracts/src/common/row-id.ts`,
  `z.uuidv7()` — estricto a la versión 7, un UUID v4 bien formado también se rechaza), reemplaza el
  `z.string()` pelado en los 13 archivos de path-params y en los ~62 campos id del contrato.
- `ZodValidationPipe`/`ZodParamsPipe` ganan un chequeo de `meta({errorCode})` (vía el helper
  `zod-issue-meta.ts`, que camina el schema hasta el nodo que falló — soporta campos anidados y
  elementos de array) para mapear cualquier falla de `rowId` a un único código compartido
  **`INVALID_ID_FORMAT`** (con `field`), sin tocar el resto de su comportamiento — un id malformado se
  rechaza en `400` antes de tocar la base de datos.
- **El orden de declaración de rutas (`GET /transactions/summary`/`transfers/:groupId` antes de
  `:id`) sigue siendo necesario** — Nest resuelve el ruteo por orden de declaración antes de que corra
  cualquier validación de formato, así que esto no es un "arreglo" de esa fragilidad, solo una segunda
  capa de defensa independiente (research.md Decision 5 de specs/016 lo documenta explícitamente para
  que nadie intente removerlo creyendo que ya no hace falta).
- `specs/009/quickstart.md`'s SC-007 se reescribió para verificar el comportamiento real (antes se
  cumplía solo trivialmente, porque nada validaba nada).
- Deliberadamente fuera de alcance: verificar OWNERSHIP de una FK (eso es el punto 3 más abajo) — esto
  valida solo forma, no que el id sea del usuario.

Detalle completo: `specs/016-unified-row-ids/{spec,plan,research,data-model}.md`.

### 3. Seis FK del cuerpo se persistían sin verificar propiedad (§II) — **cerrado por specs/015 + specs/016 (2026-09-04)**

Ya no hay ningún punto abierto acá. La fila creada siempre llevó el `userId` del caller, así que
**nunca hubo lectura cross-tenant** — el hueco era que un id ajeno bien formado se aceptaba igual y
se escribía en una columna FK, sin comprobar que fuera del usuario. Las seis rutas originales:

- `POST /savings/entries` — `savingsGoalId`. **Cerrado por specs/015** (2026-09-03): verificación
  contra el puerto de `savings-goal` en `create-savings-entry.handler.ts`/`update-savings-entry.handler.ts`.
- `POST /import/transactions` — `bankAccountId` por fila. **Cerrado por specs/016** (2026-09-04):
  `import-transactions.handler.ts` deduplica los ids referenciados y verifica cada uno con el
  `BankAccountLookupPort` nuevo antes de `handle()`.
- `POST|PATCH /investments` y `POST|PATCH /recurring` — `bankAccountId`. **Cerrado por specs/016**:
  mismo `BankAccountLookupPort`, inyectado en los 4 handlers de create/update.
- `POST|PATCH /installments` — `paymentAccountId`. **Cerrado por specs/016**: reutiliza el
  `BankAccountRepositoryPort.findById` que estos handlers ya inyectaban (por el flujo de pago), sin
  agregar un puerto nuevo.
- `POST /installments` (y su `PATCH`) — `cardId`, el peor caso: `kindForCard` devuelve `null` tanto
  para "no vino tarjeta" como para "tarjeta ajena". **Cerrado por specs/016**: la conflación se
  resolvía distinguiendo los dos casos antes de aplicar la regla de negocio — `input.cardId &&
!cardKind` ahora lanza `CardNotFoundError` en vez de persistir el id ajeno en silencio.
  `kindForCard` en sí ya escopeaba por `userId` (`prisma-card-account.repository.ts:98`); el bug
  vivía enteramente en los dos handlers, no en el puerto.

`POST /wallet` (`add-wallet-item.handler.ts:47-50`, `accountOwned`/`cardOwned`) y `POST /transactions`
(`movement-policy.ts:116,119`, `CardAccountMismatchError`) **ya validaban correctamente antes de esta
auditoría** — eran el patrón a espejar, no violaciones; verificado leyendo ambos handlers antes de
escribir specs/016, no asumido de la auditoría original.

Puerto nuevo: `BankAccountLookupPort.accountOwned(userId, accountId)`
(`bank-account/domain/ports/bank-account-lookup.port.ts`), mismo patrón liviano que
`CountryLookupPort`/`FinancialInstitutionLookupPort` — una lectura acotada de una tabla que el
dominio consumidor no es dueño, en vez de importar el puerto completo. Detalle completo:
`specs/016-unified-row-ids/{spec,plan,research,data-model}.md` (User Story 4, agregada 2026-09-04
por decisión explícita del dueño del producto — extiende specs/016 en vez de abrir spec propia).

### 4. Escrituras sin protección contra reintento (§VII) — **cerrado por specs/015 (2026-09-03)**

Ya no hay ningún punto abierto aquí para las diez rutas que mueven dinero. Antes de specs/015 no existía
`Idempotency-Key` en el repo — cero header, cero tabla de dedupe, cero store de hash — y sólo lo grande
estaba cubierto por máquinas de estado y unique constraints (pago de facturación, wallet). Ahora:

- `POST /transactions`, `POST /transactions/transfers`, `POST /installments`,
  `POST /installments/:id/payments/:seq/pay`, `POST /accounts/:id/credit-statements/:id/pay`,
  `POST /debts/:id/settle`, `POST /debts/:id/unsettle`, `POST /debts/:id/payments`,
  `DELETE /debts/:id/payments`, `POST /savings/entries` — las diez exigen `Idempotency-Key` y responden
  vía `BaseIdempotentCommandHandler` (forma (c) del principio VII: identidad de request del cliente +
  tabla nueva `idempotency-record` con `@@unique([userId, key])`).
- `POST /debts/:id/settle` ya no re-estampa `settledAt` en cada llamada (`DebtAlreadySettledError`
  nuevo) y `register-payment`/`undo-payment` cierran su doble-clic con el mismo mecanismo, más
  `findOneForUpdateWithTx` para la carrera de concurrencia genuina (probado: 6 peticiones simultáneas →
  avanza exactamente 6, no menos).
- **Import y adjuntos quedaron deliberadamente fuera de alcance**, verificado por la auditoría de
  specs/015 antes de escribir la spec, no olvidado: `POST /import/transactions` no tiene NINGÚN
  llamador — la ruta web es un placeholder, cero peticiones reales — y no aplica delta de saldo ni cupo,
  así que no cargaba el riesgo que esta feature necesitaba cerrar; queda para cuando exista un cliente
  real. La subida de adjuntos sigue con `attachmentId` aleatorio en el `storageKey` (por diseño, para que
  dos archivos homónimos convivan) y no forma parte de este mecanismo.
- **Límite conocido y aceptado, no arreglado**: recargar la página a mitad de un envío pierde la clave en
  memoria (`useIdempotencyKey`) — el reenvío es un intento genuinamente nuevo y puede duplicar. Evitarlo
  exige persistir borradores, spec aparte.

Detalle completo: `specs/015-idempotent-money-writes/{spec,plan,research,data-model}.md`.

### 5. El cursor de paginación no está firmado (§ paginación keyset) — **cerrado por specs/017 (2026-09-04)**

Ya no hay ningún punto abierto acá. Antes de specs/017, `transaction/application/queries/
transaction-cursor.ts` era `base64url("<ISO8601>|<id>")` sin MAC, sin secreto, sin versión — un `atob`
devolvía la PK en claro y cualquiera podía forjar un cursor arbitrario (sólo movía la ventana de la
página, no el tenant, ya que la query sigue scopeada por `userId`, pero la constitución decía "opaque"
y el código no lo era). Ahora:

- `encodeCursor`/`decodeCursor` (mismo archivo) producen y verifican
  `base64url("<versión>|<ISO8601>|<id>") + "." + base64url(HMAC-SHA256(secreto, ese payload))` — la
  versión viaja DENTRO del payload firmado, así que un intento de downgrade también lo cubre el MAC.
  Verificación con `crypto.timingSafeEqual` (tiempo constante). Cualquier MAC que no calce, versión no
  reconocida, o cursor sin exactamente un `.` → `INVALID_CURSOR` (mismo error de dominio de siempre,
  esta feature amplía qué lo dispara).
- Secreto nuevo **`CURSOR_SIGNING_SECRET`** (`apps/api/.env.example`, mismo patrón "change-me-…" que
  `JWT_ACCESS_SECRET`), leído vía `infra/config/cursor.config.ts`'s `getCursorSigningSecret` —
  `ListTransactionsQueryHandler` lo resuelve una vez con `ConfigService.getOrThrow` (falla rápido en
  el boot si falta, igual que los secretos JWT).
- Los cursores en vuelo se invalidan al desplegar — aceptable, viven un scroll (Decision 4 de
  `specs/017`).

Detalle completo: `specs/017-opaque-identifiers/{spec,plan,research,data-model}.md`.

### 6. Las claves de object storage derivan de ids (§ uploads) — **cerrado por specs/017 (2026-09-04)**

Ya no hay ningún punto abierto acá tampoco. Antes de specs/017, `attachment-policy.ts:48-63`
construía `u/<userId>/t/<transactionId>/<attachmentId>-<slug>`, y esa clave viajaba **verbatim dentro
de la URL prefirmada** que se le entrega al navegador (`s3-object-storage.adapter.ts:45-49`, TTL
300s) — el `userId` llegaba a la barra de direcciones, al header `Referer` y a cualquier caché
intermedia; era el único camino por el que un `userId` salía de la app fuera del JWT. Ahora:

- `storageKeyFor()` (mismo archivo, ya sin parámetros) devuelve un `randomUUID()` (v4) plano — sin
  prefijo, sin segmentos de ruta, sin relación con `userId`/`transactionId`/`attachmentId`/nombre de
  archivo. **Deliberadamente UUID v4 y no `generateRowId()`** (UUID v7, el estándar de specs/016 para
  el resto de las filas): v7 embebe un timestamp de 48 bits que filtraría la hora de subida, y el
  objetivo acá es que la clave no revele nada extraíble, ni siquiera eso — un `storageKey` es una
  llave de bucket opaca, no el identificador de una fila.
- `fileName` sigue en su propia columna, nunca se leyó desde la storage key (verificado antes de
  escribir la spec: sólo `RemoveAttachmentHandler`/`ListAttachmentsHandler` leen `storageKey`, ambos
  como llave de lookup opaca).
- **Sin migración de objetos**: las filas `TransactionAttachment` ya existentes conservan la clave
  vieja (sigue resolviendo contra lo que haya en el bucket local); sólo las subidas NUEVAS obtienen el
  formato opaco. `specs/010-movement-transfers-attachments/data-model.md:34-35`, que ratificaba el
  formato derivado, queda contradicho por esta enmienda — anotado ahí también.

Detalle completo: `specs/017-opaque-identifiers/{spec,plan,research,data-model}.md`.

### 7. Sin política de versionado de API (gap declarado, no violación)

La constitución **no tiene** cláusula de versionado de API HTTP, deprecación ni breaking change de
contrato. El prefijo `/api/v1` es una convención de nombre sin nada detrás: nada dice qué puede cambiar
dentro de `v1`, qué obliga a un `v2`, ni por cuánto tiempo se sirve una forma vieja.

No es urgente y por eso se dejó fuera de la enmienda: hay **cero consumidores externos** (una sola SPA
contra un único origen CORS, sin OpenAPI publicado, sin app móvil, sin integraciones). Queda registrado
para que sea una decisión postergada y no una que nadie vio.

**Para hacerlo real**: escribir la cláusula ANTES de que exista el primer consumidor externo. Los puntos
1, 2 y 6 de esta sección (ya cerrados) fueron cambios de contrato/formato interno; si aparece un
consumidor externo, cualquier cambio equivalente en el futuro debe resolver esto primero.

## Monetización — plan de pago (supuesto, no decidido)

La página pública de Precios (`/precios`) muestra **solo el plan gratis** y no menciona ningún plan de
pago: lo que sigue son supuestos de trabajo, no compromisos, y no deben aparecer en la landing hasta
que se decidan. Se exploraron en el lienzo "fik · Precios" (variantes PL2, PL2a y PL2b).

- **Nombre provisorio**: "Cumbre" (sigue la cordillera de la marca; también se barajaron Plus/Pro).
  El plan gratis se llamó "Base" en el lienzo, pero en la página pública no lleva nombre, para no
  insinuar que existen otros.
- **Precio**: sin definir.
- **Qué sumaría el plan de pago** (nada de esto existe hoy):
  - _Organización_: espacios separados (personal, negocio, la casa), etiquetas propias además de la
    categoría (las plantillas de movimientos ya existen y son gratis, specs/037).
  - _Automatización_: reglas que categorizan solas, recurrentes que se registran el día que tocan (hoy
    los recurrentes son solo informativos), recordatorios antes de cada vencimiento.
  - _Conexión_: sincronización con bancos — el único ítem con un costo real por cuenta (se le paga a un
    intermediario), por eso sería de pago.
- **Límites que NO se cruzan**: exportar tus datos debe quedar en el plan gratis — la portabilidad es un
  derecho del titular (Ley 21.719), no una función premium.
- **Promesas consideradas, sin aprobar**: nada de lo gratis se mueve al plan de pago; sin publicidad ni
  venta de datos en ningún plan; si alguien deja el plan de pago no se borra nada, solo se detiene lo
  automático. Antes de publicar cualquiera, validarla como decisión de negocio.
- **Relacionado**: "Perfil · 5. Plan, uso y facturación" — la sección de ejemplo (límites "6/10" y
  un "Ver Pro") se retiró del Perfil el 2026-09-25 por contradecir "sin límites artificiales"; se
  reconstruye cuando esto se decida.

**Para hacerlo real**: decidir nombre, precio y lista; modelo `Plan`/`Subscription` + proveedor de
pagos (ver Perfil · 5); recién entonces volver a mostrar el plan de pago en `/precios`.

## Cumplimiento y operación — requiere financiamiento (registrado 2026-10-11)

Cosas identificadas al poner fik en producción que **implican costo** y por eso esperan a que exista
una fuente de ingresos (ver "Monetización") que permita mantener el proyecto por su cuenta. Ninguna
bloquea operar hoy con pocos usuarios conocidos; todas conviene resolverlas **antes de abrir a
usuarios reales** o, a más tardar, del **15-10-2027** (entrada en vigencia de la Ley 21.719, postergada desde el
1-12-2026 por la Ley 21.855).

1. **Revisión legal (abogado).** Estado de cada punto (revisado el 2026-10-14):
   - **Cláusulas contractuales modelo chilenas** (Res. RAEX202503748) con los proveedores: hoy ningún
     DPA las incorpora y con AWS, Cloudflare o Resend no se negocia un contrato propio. **Nada que
     hacer por ahora**: se espera a que la Agencia publique cómo aplicarlas con proveedores de nube
     (revisado el 2027-01-01: aún no hay guías ni Consejo Directivo; próxima revisión, 15-07-2027).
     Evidencia y decisión en `.compliance/docs/21719-anexo-transferencias.md`.
   - ~~Umbral de **18 años** para exigir tutor~~ — **riesgo aceptado (2026-10-14)**. No se verificó
     contra el texto de la ley (que distingue tramos de 14 y 16), pero 18 es el umbral más estricto:
     cubre cualquier umbral menor y solo puede pedir tutor de más, nunca de menos. Se mantiene.
   - ~~**Anonimización** al eliminar la cuenta con historial~~ — **resuelto (2026-10-14)**: la opción
     "conservar mi historial de forma anónima" se eliminó. Era seudonimización (mismo `userId`,
     números de cuenta, texto libre que nombraba a terceros, patrón reidentificable) sin base legal
     una vez pedida la supresión. Eliminar la cuenta borra todo; `keepHistory` sigue aceptado e
     ignorado en el contrato para clientes viejos (quitarlo cuando ninguno lo envíe). Política de
     privacidad actualizada (versión `2026-10-14`).
   - **Revisión de la política de privacidad publicada** por un abogado: **para cuando haya
     presupuesto**, antes de abrir a usuarios que no sean conocidos.
2. **Correo de contacto con DPA.** `contacto@mifik.cl` llega a un Gmail personal, sin contrato de
   encargado. Opción: Google Workspace (o similar) para `@mifik.cl`. Costo: suscripción mensual por
   usuario.
3. **Sociedad (SpA).** Hoy el responsable de los datos es Simón Sáez como persona natural, con su RUT
   publicado en la política. Una SpA separa la identidad y el patrimonio personales del proyecto.
   Costo: constitución (gratuita en "Empresa en un Día") más contabilidad e impuestos mensuales.
4. **Marca "fik" en INAPI.** Pendiente desde la elección del nombre; presentarla antes del lanzamiento
   público. Costo: tasas de solicitud y de registro por clase.
5. **Plan pagado de AWS.** La cuenta está en el plan gratuito (con créditos), que limita los respaldos
   de la base a 1 día y se cierra al vencer los créditos o a los 6 meses si no se pasa al plan pagado.
   Costo: ≈ US$35/mes de infraestructura en AWS Chile (`docs/DEPLOY.md`), hoy cubierto por los créditos.
   **Decisión (2026-10-14):** se resuelve cuando se consuman los créditos del plan gratuito.
6. **Correos sobre la cuota gratuita de Resend.** Si el volumen crece, activar _Pay-as-you-go_
   (US$0,90 por cada 1.000 correos extra) para que la verificación de correo y la recuperación de
   contraseña no dejen de llegar.

**Puntos 2, 3, 4 y 6: para después** (decisión 2026-10-14), cuando haya financiamiento.

Revisar además, el 15-07-2027, si la Agencia de Protección de Datos publicó guías sobre cómo
aplicar las cláusulas modelo con proveedores de nube (eso no cuesta, pero puede cambiar el punto 1).

## Tipos de cambio y facturación en otra moneda (spec 030)

### 1. La fuente es un tercero (mindicador.cl), sin SLA

El registro diario depende de `https://mindicador.cl/api`. Si cae, el reintento horario (8:00–20:00,
hora de Chile) y el arrastre del último valor cubren el día, pero nada avisa a la persona: solo se ve
"dato arrastrado" en la pantalla Tipos de cambio y en los estimados. Se puede apuntar a otra fuente con
`EXCHANGE_RATE_SOURCE_URL`; cambiarla de verdad (Banco Central) exige credenciales.

### 2. ~~Un pago parcial en otra moneda no deja el uso del tope al día~~ — resuelto (2026-10-15)

Lo que un pago parcial deja sin cubrir viaja como `carriedOverAmount` al período siguiente de esa
moneda, que no es un movimiento. Ahora se suma al uso del tope en otra moneda de la tarjeta
**principal** (donde cae toda liquidación), tanto al mostrarlo (`account-dto.mapper.ts`'s
`foreignLimitWithCarry`, el KPI "Crédito · USD") como al validar una compra
(`transaction/application/card-limit-usage.ts`'s `cardLimitUsage`, usado por crear/editar movimiento
y por la plantilla), vía `CreditStatementLookupPort.carriedOverOwed`. Las dos rutas cuentan ahora lo
mismo: solo lo no liquidado (`STILL_OWED`, que además trata un período traspasado como liquidado).

### 3. ~~Pago y prepago en otra moneda no se deshacen desde Movimientos~~ — resuelto (2026-10-15)

Un prepago en otra moneda son dos movimientos unidos por **`Transaction.settlementPairId`**: eliminar
cualquiera de los dos desde Movimientos deshace el par mientras su facturación no esté liquidada.

**Deshacer pago**, en ambas monedas: el botón "Deshacer pago" de la facturación
(`DELETE …/credit-statements/:id/payment`) o eliminar el movimiento del pago en Movimientos deshacen
el pago entero con la misma función: borra sus movimientos, devuelve a la cuenta de origen lo que
salió, en pesos devuelve el cupo y deja las cuotas facturadas sin pagar, y quita el arrastre del
período siguiente (se rechaza si ese ya está pagado). Antes, el gasto de un pago se podía editar o
eliminar solo, dejando la facturación pagada con la plata ya devuelta; ahora editarlo se rechaza.
Queda fuera: una facturación importada como pagada no tiene pago que deshacer.

### 4. ~~Traspasar una facturación USD vencida a pesos (spec 028 US3)~~ — resuelto (2026-10-15)

`POST`/`DELETE /accounts/:id/credit-statements/:statementId/transfer` (idempotentes). Traspasar una
facturación en otra moneda, cerrada, vencida y sin liquidar (`canTransferStatement`) registra la
liquidación en USD en la tarjeta principal, un cargo del emisor en pesos (`financeCharge`, categoría
`CURRENCY_TRANSFER`) en la facturación abierta en pesos, sube `creditUsed` y deja el período
TRANSFERRED. Deshacer aplica exactamente `transferReversal` (lo mismo que muestra la confirmación) y
se rechaza si la facturación en pesos que recibió el cargo ya está pagada (`TRANSFER_ALREADY_BILLED`).
Web: "Traspasar a CLP" en la fila (`TransferStatementPanel`, monto sugerido con el dólar del día y
editable), la fila traspasada muestra a cuánto pasó, y "Deshacer traspaso". El cargo en pesos es de
solo lectura en Movimientos.

### 5. Los valores son uno por día y moneda, no por hora

El dólar observado es el valor oficial del día; el de hoy suele publicarse a media jornada, así que el
"vigente" de la mañana es el de ayer (marcado arrastrado hasta que llega el real).

## Sitio público separado (spec 031)

La landing es su propia app estática (`apps/landing`, Astro) y la app (`apps/web`) ya no la contiene.
Lo que el código no puede resolver solo y queda para el despliegue:

### 1. ~~Redirecciones HTTP reales en el hosting~~ — resuelto (2026-10-15)

Las direcciones antiguas (`/precios`, `/nosotros`, `/privacidad`, `/preguntas`, con y sin barra
final) responden **301** a su página en `/es/` desde `apps/landing/public/_redirects` (un test lo
mantiene igual a `LEGACY_REDIRECTS`). La raíz `/` responde **302** a `/es/` o `/en/` según
`Accept-Language`, con `Vary: Accept-Language`, desde una Pages Function
(`apps/landing/functions/index.ts` → `src/lib/rootRedirect.ts`); el deploy sube la landing desde
`apps/landing` para que wrangler la incluya. Ambas conservan la query (`?acceso=…&volver=…`) y el
navegador conserva el `#hash`. Verificado con `wrangler pages dev`. Las páginas de redirección
estáticas (con `noindex`) siguen en el build solo como respaldo donde no corren reglas del hosting.
Antes, Search Console las reportaba como "Excluida por una etiqueta noindex".

### 2. El API debe compartir dominio registrable con la landing y la app

El traspaso de sesión funciona porque las cookies del API son `SameSite=Lax` y las tres viven bajo
el mismo sitio (`mifik.cl`, `app.mifik.cl`, `api.mifik.cl`; en desarrollo, `localhost` con
puertos distintos). Un API en otro dominio (p. ej. un `*.onrender.com`) rompería el inicio de
sesión desde la landing: el navegador no enviaría las cookies desde `app.mifik.cl`. `CORS_ORIGIN`
debe listar la landing y la app.

### 3. Llaves de acceso con otro `rpId`

Una llave de acceso queda atada al `rpId` con que se registró. Con `PASSKEY_RP_ID` = `mifik.cl`
sirve en la landing y en la app; una llave registrada en desarrollo o antes de fijar
`PASSKEY_RP_ID` (con `rpId` = `localhost` o `app.mifik.cl`) no funciona en la landing y hay que
registrarla de nuevo desde Perfil.

### 4. Verificación en navegador — Lighthouse hecho en producción (2026-10-15), faltan los flujos de acceso

**Lighthouse 12.8 móvil contra `https://mifik.cl`** (Chrome sin interfaz, 2026-10-15): `/es/`,
`/es/about/`, `/es/privacy/`, `/es/pricing/` y `/es/faq/` dan Accesibilidad, Recomendaciones y SEO
100, Rendimiento 97–99, TBT ≤ 10 ms, CLS ≤ 0,013 y **LCP 1,9 s** (meta SC-003: ≤ 2 s; una corrida
aislada de `/es/about/` dio 2,4 s, tres repeticiones dieron 1,9 s). El elemento LCP es el `<h1>`:
~800 ms de respuesta del servidor + ~1,1 s de render (CSS y fuente), sin margen si la página crece.
Comprobado también con `curl`: título propio, `canonical`, `hreflang` es/en/x-default, `og:image`,
y la app con `noindex, nofollow`.

**Navegador real (2026-10-20):** verificados a mano en producción los escenarios 4–11, 13 y 15 del
`quickstart.md` de la spec 031. El 12 (`volver=//evil.com`) falló con sesión activa: la landing abría
el panel de login en vez de ir a la app. Corregido en `scripts/access.ts` (commit `a5274710`: con
`?acceso=` y sesión, va directo a `appUrl(volver)`). **Falta** repetir el 12 en producción, con
sesión y en incógnito, cuando ese commit esté desplegado.

### 5. ~~La consulta de sesión deja errores en la consola~~ — resuelto (2026-10-09)

La landing consultaba `GET /auth/me` y, ante un 401, `POST /auth/refresh`: para un visitante sin
sesión eran dos 401 que Chrome registra como errores (Lighthouse "Recomendaciones" 96). Ahora
consulta **`GET /auth/session`**, sin guard, que siempre responde 200 con `{ signedIn }` (access
token válido con su sesión viva, o si venció, refresh token válido con la suya; no rota nada).

## SEO del sitio público (card ClickUp 17tgmdxpadg)

Plan completo en la card: ganar búsquedas específicas que fik ya resuelve en vez de competir de
frente por "finanzas personales". Hecho: **Valor UF y dólar observado** (spec 033: 4 páginas, bloque
en el home, endpoint público, rebuild programado). Pendiente:

1. **Más herramientas públicas**: el conversor UF ↔ CLP ↔ USD como página propia se construyó (spec
   037, rama `037-uf-dollar-converter`) y se **descartó** el 2026-10-25 sin publicarse: no aportaba
   valor frente al conversor que ya tienen las páginas de UF y dólar (spec 033). El simulador de compra
   en cuotas y la calculadora de pago mínimo salieron de esta card a una feature propia.
2. **Guías** (colección de contenido en el landing, spec 035): publicadas fecha de cierre y de pago,
   tarjetas adicionales y cupo compartido, línea de crédito vs tarjeta, compras en dólares y cuotas
   sin interés. CuentaRUT descartada (2026-10-25): las búsquedas son de trámite con BancoEstado y
   fik no aporta más que el techo de saldo.
3. **Señales de confianza**: hecho (2026-10-25) — cada guía la firma Simón Sáez, fundador de fik,
   con enlace a su presentación en Nosotros (`/<lang>/about/#author`) y `Person` en el JSON-LD;
   fuentes y fecha de revisión ya estaban. Queda, fuera del código, conseguir enlaces externos a
   mifik.cl.
4. **Medir** (subtarea aparte, para no mezclarla con lo que se construye): Lighthouse móvil en producción de las 4 páginas de indicadores (local: 100/100/100/100,
   LCP 1,7 s) y, en Search Console, impresiones de "uf"/"dólar" a las 8 semanas (SC-006).
5. Páginas por mes o por día de UF y dólar: **descartadas** (2026-10-25), sin valor suficiente frente a
   la fecha elegible de las páginas de indicadores. El euro entra como indicador solo cuando la app
   agregue EUR como moneda (card "Añadir Euro").
6. **El API se rastrea** (Search Console, 2026-10-25: "Se ha bloqueado debido a otro problema de tipo
   4xx"): la propiedad de dominio `mifik.cl` incluye `api.mifik.cl`, y Google pide endpoints que
   encuentra en el JavaScript (`/api/v1/auth/me` responde 401). `api.mifik.cl/robots.txt` es el
   gestionado de Cloudflare, sin `Disallow`. **Hecho en código** (rama `fix/api-noindex`,
   `infra/http/no-index.ts`): el API sirve su propio `robots.txt` con `Disallow: /` y marca toda
   respuesta `X-Robots-Tag: noindex, nofollow`. Falta, una vez en producción: comprobar que
   `https://api.mifik.cl/robots.txt` trae el `Disallow` (Cloudflare antepone sus content signals al del
   origen) y apretar "Validar corrección" en Search Console.

## Seguridad — pendiente tras la revisión de run-3 (2026-11-12)

Lo arreglado está en CLAUDE.md (bullet "Security run-2 fixes" y sus anexos). Queda:

1. ~~**Certificado propio de Authenticated Origin Pulls**~~ — **hecho (2026-11-12)**: Cloudflare
   presenta un certificado de cliente propio de `mifik.cl` (AOP por zona) y Caddy confía solo en él
   (`deploy/origin-pull-mifik.pem`). **Vence el 2029-11-11**: rotarlo antes (`docs/DEPLOY.md` §7.2).
2. ~~**CSP de scripts y estilos**~~ — **hecho (2026-11-12)**: después del build, `scripts/csp.mjs` de
   cada app (helper compartido `packages/ui/csp.mjs`) hashea cada script inline de `dist/**/*.html` y
   escribe la política completa en `dist/_headers` (`default-src 'self'`, `script-src 'self'` + hashes,
   sin `'unsafe-inline'`/`'unsafe-eval'` en scripts; estilos con `'unsafe-inline'` por los `style=` de
   las ilustraciones). La app apaga el JIT de Zod (`@finance/contracts/browser`'s `disableSchemaJit`),
   que si no probaba `new Function` en cada página. Probado en Chrome headless con la política
   aplicada: 17 páginas del landing (con y sin el beacon de analytics, panel de acceso abierto) y 16
   pantallas de la app con sesión (incluida la plantilla Excel), sin violaciones. Se aplica directo,
   sin pasar por `Report-Only`. Si una página nueva carga algo de otro origen, hay que agregarlo en
   `apps/{web,landing}/scripts/csp.mjs`.
3. ~~**`increment*WithTx` por id**~~ — **hecho (2026-11-12)**: `incrementBalanceWithTx`,
   `incrementCreditUsedWithTx`, `adjustOpeningWithTx`, `updateAmountWithTx`, `deleteWithTx`,
   `saveUpdateWithTx` y `removeWithTx` reciben `userId` y escriben con `where: { id, userId }`; una
   fila ajena lanza (P2025) y revierte la transacción (`owner-scoped-writes.integration.spec.ts`).
4. ~~**Documento SSM `fik-deploy`**~~ — **hecho (2026-11-15)**: el deploy de v1.4 corrió con él y
   después se quitó `AWS-RunShellScript` de la política inline `fik-deploy` del rol; quedó igual a
   `deploy/aws/github-deploy-permissions-policy.json`. GitHub solo puede correr `deploy.sh <tag>`
   en el servidor.
5. ~~**`deploy/` en el servidor**~~ — **sincronizado (2026-11-12)**: `deploy.sh`, `docker-compose.yml`
   y `Caddyfile` de `/opt/fik` iguales al repo; Caddy pasó de 2.8 a 2.11.9 y Vector quedó fijado por
   digest. Sigue siendo a mano: cada cambio en `deploy/` hay que copiarlo (sección 8 de DEPLOY.md).
6. ~~**wrangler** se bajaba con `npx`~~ — **hecho (2026-11-14, run-3)**: fijado con todo su árbol en
   `.github/wrangler/package-lock.json`, instalado con `npm ci --ignore-scripts` solo en los jobs que
   suben a Pages (no en el install del monorepo), con su propia entrada de Dependabot.
7. **Límite por IP en memoria**: se pierde al reiniciar y, en el minuto de deploy con dos contenedores,
   un cliente puede llegar al doble. Aceptado con un solo servidor. Lo mismo vale para los contadores
   en memoria nuevos de run-3 (`loginDeviceFailures`, `sessionPasswordFailures`).
8. ~~**Rama del entorno `production` en GitHub**~~ — **hecho** (verificado 2026-11-15): el entorno
   `production` solo acepta despliegues desde `main`.
9. ~~**Archivos huérfanos de antes de la cola**~~ — **hecho (2026-11-14)**: el cron de mantenimiento
   barre el bucket a diario (`SweepOrphanObjectsCommand`, hasta 20.000 objetos) y encola los que no
   tienen fila. Necesita el permiso `s3:ListBucket` sobre el bucket; sin él el paso falla y queda en
   el log, sin detener los demás.
10. ~~**Cuota de adjuntos**~~ — **hecho (2026-11-15, run-4)**: se vuelve a contar y se guarda la
    fila en una sola transacción con un candado por usuario (`saveWithinQuota`).
11. ~~**Límites con lecturas viejas**~~ — **hecho (2026-11-14)**: toda escritura que mueve saldo o cupo
    bloquea las cuentas y revisa el efecto neto dentro de su transacción
    (`assertAccountEffectsLocked`), y crear/editar un movimiento vuelve a calcular ahí el sub-tope de
    la tarjeta y el cupo en otra moneda. Quedan fuera a propósito: borrar un movimiento (deshacer
    siempre debe poder hacerse) y la importación de la plantilla (reproduce su propia línea de
    tiempo).

## Seguridad — pendiente tras la revisión de run-4 (2026-11-15)

Lo arreglado está en CLAUDE.md (bullet "Security run-4 fixes"). Queda, todo de infraestructura:

1. ~~**Secretos de deploy en el entorno `production`**~~ — **descartado (2026-11-15)**: siguen como
   secretos del repositorio. Nadie más tiene escritura y el entorno ya exige `main`; se revisa si
   entra otro colaborador.
2. ~~**Subida a Cloudflare en un job aparte**~~ — **hecho (2026-12-16)**: `deploy.yml` (`web-build`/`web`,
   `landing-build`/`landing`) y `landing-rates.yml` (`build`/`publish`) construyen sin el token de
   Cloudflare y pasan `dist/` como artefacto (1 día); el job que publica solo hace checkout de
   `.github/wrangler`, instala el uploader fijado y sube. Queda `SENTRY_AUTH_TOKEN` en el job de build de la
   app (sube los source maps); es de solo subida, otro alcance. Se confirma en el próximo deploy.
3. ~~**Condición de `ref` en el rol de AWS**~~ — **hecho (2026-11-15)**: el `sub` del token OIDC
   del repo incluye el `ref` y `fik-github-deploy` solo acepta
   `…:environment:production:ref:refs/heads/main` (`docs/DEPLOY.md` §5b). Confirmado
   en el deploy de v1.4.
4. ~~**`bcryptjs` en el event loop**~~ — **hecho (2026-12-16)**: `bcrypt` nativo 6 (+ `@types/bcrypt`), mismo
   formato `$2b$`, así que los hashes guardados siguen valiendo; corre en el hilo de libuv, no en el
   event loop. Trae binario para `linux-arm64` glibc (el servidor Graviton). Se confirma al construir la
   imagen en el próximo deploy.
5. ~~**Barrido de huérfanos y bucket compartido**~~ — **documentado (2026-12-16)**: regla escrita en
   `docs/DEPLOY.md` §5a-bis (el bucket es exclusivo de los adjuntos).
