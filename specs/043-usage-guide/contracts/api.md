# API contract (043)

## `POST /api/v1/auth/me/help/seen`

Marca como vista la guía de una sección para la persona autenticada.

- Guard: `JwtAuthGuard` (cookie de acceso). `userId` = JWT.
- Body (`auth.markHelpSeenRequestSchema`, `.strict()`):

```json
{ "section": "installments" }
```

- `204 No Content`: la sección quedó (o ya estaba) en `helpSeenSections`.
- `400 VALIDATION_FAILED` (`field: "section"`): no es uno de los 13 ids, o el cuerpo trae otra clave.
- `401`: sin sesión.
- Idempotencia: forma (a) — estado absoluto "pertenece al conjunto"; repetir no cambia nada. Escritura atómica condicional (`array_append … WHERE NOT (section = ANY(…))`).
- Sin `Idempotency-Key`, sin límite propio (cuesta un UPDATE indexado por PK).

## `GET /api/v1/auth/me` (cambio aditivo)

`CurrentUser` gana `helpSeen: string[]` (ids de sección). Opcional en el schema: la web lo trata como `[]` cuando falta.

## Sin cambios

Ningún otro endpoint. El contenido de la guía no pasa por el API.
