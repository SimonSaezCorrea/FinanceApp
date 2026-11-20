# Quickstart — validar 042

## Prerrequisitos

- `pnpm install`, Docker con Postgres local, `pnpm --filter @finance/api exec prisma migrate dev`
  (aplica `20261119120000_support_messages`).
- `pnpm dev`; entrar con el usuario demo.

## Escenarios

1. **Enviar (US1)**: barra lateral → "Ayuda y sugerencias" → tipo "Soporte", asunto y mensaje →
   ver datos técnicos (sección, v1.N, navegador) → Enviar → confirmación; aparece en "Mis mensajes"
   como Recibido. En local el correo está apagado: la fila queda con `teamNotifiedAt` null.
2. **Sin datos técnicos**: desmarcar "Incluir datos técnicos" → la fila guarda null en esas columnas.
3. **Doble envío**: el mismo `Idempotency-Key` dos veces → una fila (`curl` o test e2e).
4. **Límite (US4)**: 5 envíos → el sexto responde 429 `SUPPORT_MESSAGE_LIMIT_REACHED` con `retryAt`;
   el formulario conserva el texto y muestra la hora.
5. **Desde un error (US3)**: `/accounts/<uuid-inexistente>` → bloque "no encontrado" → "Reportar este
   error" → tipo Reporte de error, sección `/accounts/:id`, código; un aviso emergente no lo ofrece.
6. **Estado (US2)**: en la base,
   `UPDATE "support-message" SET status='ANSWERED' WHERE id='…';` → `answeredAt` se llena solo; la
   lista muestra Respondido.
7. **Eliminar (FR-020)**: borrar uno de Ayuda → desaparece de la tabla; uno de Producto → sigue con
   `userId` null.
8. **Eliminar cuenta (US5)**: cuenta con ambos → Ayuda borrados, Producto con `userId` null.
9. **Retención**: `answeredAt` de un Ayuda a 7 meses atrás → correr el paso de mantenimiento (test de
   integración) → borrado.
10. **Descargar mis datos**: Excel con hoja "Mensajes de soporte"; JSON con `supportMessages`.

## Comandos

- `pnpm --filter @finance/contracts test`
- `pnpm --filter @finance/api test:unit`
- `pnpm test:integration:local test/integration/domains/support-message test/e2e/domains/support-message test/e2e/domains/user`
- `pnpm --filter @finance/web exec vitest run src/domains/support src/shared src/app src/domains/profile src/i18n`
- `pnpm typecheck`, `pnpm --filter @finance/web lint`, `pnpm check:boundaries`
