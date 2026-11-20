# Implementation Plan: Formulario de soporte y sugerencias en la app

**Branch**: `042-support-messages` (sobre `dev`) | **Date**: 2026-11-19 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/042-support-messages/spec.md`

## Summary

Una persona con sesión escribe al equipo desde la app (barra lateral, Perfil o un error), con tipo,
asunto, mensaje y datos técnicos opcionales sin datos financieros; el mensaje se guarda en una
tabla-dominio nueva `support-message` y un aviso por correo llega a contacto@mifik.cl con respuesta a
su correo confirmado, enviado después del commit y reintentado si falla. "Mis mensajes" muestra el
estado (que el equipo cambia en la base; un trigger fecha "Respondido"). Envío idempotente (forma c),
límite de 5 en 24 h contado sobre las reservas de idempotencia, borrado propio y al eliminar la cuenta
según la clase (Ayuda se borra, Producto queda anónimo), barrido de Ayuda respondida a los 6 meses,
política de privacidad y "Descargar mis datos". Ver [research.md](./research.md) R1–R13.

## Technical Context

**Language/Version**: TypeScript, Node 22.

**Primary Dependencies**: NestJS 11 + `@nestjs/cqrs`, Prisma 7, zod (`@finance/contracts`), React 19 +
TanStack Query + react-router v8 (web), i18next. Sin dependencias nuevas.

**Storage**: PostgreSQL 16 — tabla nueva `support-message` + trigger; migración expand-only.

**Testing**: Vitest — unit (fakes), integration y e2e contra Postgres desechable
(`pnpm test:integration:local`), web con Testing Library.

**Target Platform**: API en EC2 (Docker), web SPA en Cloudflare Pages.

**Project Type**: web (monorepo `apps/api` + `apps/web` + `packages/*`).

**Performance Goals**: envío < 1 s percibido; el correo nunca bloquea la respuesta.

**Constraints**: ningún dato financiero agregado por la app (FR-005); el aviso no puede perder el
mensaje (FR-008); correo apagado fuera de producción.

**Scale/Scope**: ≤ 5 mensajes por persona por día; lista sin paginar.

## Constitution Check

_GATE: Must pass before Phase 0 research. Re-check after Phase 1 design._

- **I/IV (contratos zod, dinero)**: esquemas en `packages/contracts/src/support`, `.strict()`; no hay
  dinero. ✅
- **II (aislamiento por usuario)**: toda consulta por `userId` de la sesión; el `DELETE` filtra por
  `userId`; la purga y el reintento de avisos son comandos `scope: "system"` (excepción nombrada). Un
  mensaje anónimo (`userId` null) no es visible para nadie. ✅
- **III (i18n es/en)**: textos nuevos en `packages/i18n/src/{es,en}.json`; el correo al equipo en
  español (no es para la persona). ✅
- **V (errores con código)**: `SUPPORT_MESSAGE_LIMIT_REACHED`, `SUPPORT_MESSAGE_NOT_FOUND`. ✅
- **VI (una tabla = un dominio)**: dominio `support-message` con las 4 capas; lee `user`, `session` e
  `idempotency-record` solo por sus puertos (métodos nuevos de lectura en los dos últimos). ✅
- **Privacidad / Ley 21.719**: datos mínimos, sin copia del correo en la fila, borrado por clase,
  política actualizada (versión 2026-11-19), exportación. ✅

**Data gates:**

- [x] Toda entidad nueva declara formato de identificador: `SupportMessage.id` UUID v7
      (`@default(uuid(7))`), validado con `rowId` en `DELETE /support/messages/:id`.
- [x] Todo endpoint de escritura nuevo declara su idempotencia: `POST /support/messages` → forma (c)
      (`Idempotency-Key`, `supportMessage.create`); `DELETE /support/messages/:id` → forma (a) (el segundo
      intento no encuentra el mensaje del usuario: 404 sin efecto).
- [x] Toda FK aceptada desde el cuerpo declara su verificación: no se acepta ninguna FK en el cuerpo
      (`userId` sale de la sesión; el `:id` del `DELETE` se busca filtrado por `userId`).

**Post-design re-check**: sin violaciones; no hay Complexity Tracking.

## Project Structure

### Documentation (this feature)

```text
specs/042-support-messages/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/support-messages.md
├── checklists/requirements.md
└── tasks.md            # /speckit-tasks
```

### Source Code

```text
packages/contracts/src/support/            # schemas, messageClass, constantes
packages/i18n/src/{es,en}.json             # support.*, nav.support, errors.SUPPORT_*
packages/i18n/legal/privacy-policy.{es,en}.md

apps/api/prisma/schema.prisma              # SupportMessage + 3 enums
apps/api/prisma/migrations/20261119120000_support_messages/migration.sql
apps/api/src/domains/support-message/
├── domain/ (support-message.aggregate.ts, errors.ts, events/, ports/)
├── application/ (commands: create, remove, purge-answered-help, notify-pending;
│                 queries: list; listeners: notify-team; dto mapper)
├── infrastructure/prisma-support-message.repository.ts
├── presentation/support-messages.controller.ts
├── support-message.data.module.ts
└── support-message.module.ts
apps/api/src/domains/idempotency-record/   # + countRecentForOperation / oldestRecentForOperation
apps/api/src/domains/session/              # + deviceLabelOf
apps/api/src/domains/user/application/commands/delete-account.handler.ts  # borra Ayuda en la tx
apps/api/src/domains/user/application/privacy-policy-version.ts           # 2026-11-19
apps/api/src/infra/email/ (email-sender.port.ts replyTo + kind, senders/resend, templates/support-message.ts, email.config.ts SUPPORT_INBOX)
apps/api/src/infra/cron/maintenance.cron.ts  # + purge Ayuda, + reintento de avisos
apps/api/.env.example                      # SUPPORT_INBOX=
apps/api/test/{unit,integration,e2e}/domains/support-message/

apps/web/src/domains/support/ (api, hooks, lib/sectionOf.ts, components/SupportForm.tsx,
                              SupportMessageList.tsx, SupportMessageDetail.tsx, routes/SupportRoute.tsx)
apps/web/src/app/{router.tsx, AppLayout.tsx, RouteErrorBoundary.tsx}
apps/web/src/shared/ui/states.tsx          # "Reportar este error" en server/notFound
apps/web/src/domains/profile/              # fila en Perfil, export de datos
```

**Structure Decision**: el monorepo existente; dominio API nuevo siguiendo `movement-template`, dominio
web nuevo siguiendo `release-notes` (dos paneles por ancho propio).

## Complexity Tracking

Sin violaciones.
