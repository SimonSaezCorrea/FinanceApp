# Data Model: Guía de uso de mifik (043)

## Base de datos

| Tabla  | Cambio                           | Detalle                                                                                                                                                                                               |
| ------ | -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `user` | columna nueva `helpSeenSections` | `text[]`, `NOT NULL DEFAULT '{}'`. Ids de sección de la guía que la persona ya abrió. Solo crece (nunca se quitan valores). Máximo 13 valores (enum). Se borra con la cuenta (es columna del `User`). |

Migración `<timestamp>_help_seen_sections` (expand only, compatible con el código anterior: la columna tiene default). Sin tabla nueva → Principio VIII sin entidad nueva que identificar.

## Contenido (archivos, `packages/help`)

### HelpSection (registro, `src/sections.ts`)

| Campo     | Tipo                                                                                       | Regla                                               |
| --------- | ------------------------------------------------------------------------------------------ | --------------------------------------------------- |
| `id`      | `HelpSectionId`                                                                            | uno de los 13 de `@finance/contracts/help-sections` |
| `group`   | `"main" \| "money" \| "commitments" \| "goals" \| "indicators" \| "settings" \| "account"` | igual que la navegación                             |
| `appPath` | string                                                                                     | ruta de la app ("Ir a la sección")                  |
| `slug`    | `{ es, en }`                                                                               | segmento de URL del sitio, único por idioma         |

### HelpScreen (`HELP_SCREENS`)

Clave estable (`accounts.detail.billing`) → `{ section: HelpSectionId; anchor?: string }`. El ancla debe existir como `###`/`##` id en ambos idiomas.

### HelpPage (`pages/<section>/<lang>.md`)

| Parte                     | Regla                                                                             |
| ------------------------- | --------------------------------------------------------------------------------- |
| frontmatter `title`       | no vacío                                                                          |
| frontmatter `description` | 1–160 caracteres                                                                  |
| `##`                      | exactamente `purpose`, `overview`, `how`, `good-to-know`, `related`, en ese orden |
| `###`                     | id explícito `{#kebab}`, único en la página; mismo conjunto de ids en es y en     |
| capturas                  | `![alt](shot:<section>/<name>)`, alt no vacío                                     |
| enlaces internos          | `help:<section>[#anchor]`, sección y ancla existentes                             |

### HelpShot (`shots/<section>/<name>/`)

Cuatro archivos obligatorios `desktop-light.webp`, `desktop-dark.webp`, `phone-light.webp`, `phone-dark.webp` y una entrada en `shots/manifest.json`: `{ "<section>/<name>": { "desktop": {w,h}, "phone": {w,h} } }`. La declaración de cómo tomarla vive en `shots.config.mjs`.

## Contrato (`@finance/contracts`)

- `help-sections` (entrada sin zod): `HELP_SECTION_IDS` (13) y `type HelpSectionId`.
- `auth.markHelpSeenRequestSchema = z.object({ section: z.enum(HELP_SECTION_IDS) }).strict()`.
- `auth.currentUserSchema.helpSeen: z.array(z.string()).optional()` (opcional: una API anterior no la envía; un valor desconocido se ignora en la web).
