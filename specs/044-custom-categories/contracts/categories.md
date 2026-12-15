# Contrato HTTP — categorías (todas bajo JwtAuthGuard, `/api/v1`)

`reference.Category` (respuesta): `{ id, code: string|null, kind, isSystem, sortOrder, name?: string|null, icon?: CategoryIcon|null, isCustom?: boolean }`.

| Método y ruta                         | Cuerpo                        | Respuesta                                                                         | Idempotencia                                  |
| ------------------------------------- | ----------------------------- | --------------------------------------------------------------------------------- | --------------------------------------------- |
| `GET /categories`                     | —                             | catálogo + propias de la persona; cada propia trae `usageCount`                   | lectura                                       |
| `POST /categories`                    | `{ name, icon, kind }`        | 201 `Category`                                                                    | (b) único `(userId,nameKey)` + tope bajo lock |
| `PATCH /categories/:id`               | `{ name?, icon?, kind? }`     | `Category`                                                                        | estado absoluto                               |
| `GET /categories/:id/deletion-impact` | —                             | `{ transactions, installmentPlans, recurring, templates, hasExpense, hasIncome }` | lectura                                       |
| `DELETE /categories/:id`              | `{ replaceWith: id \| null }` | 204                                                                               | (a) fila terminal bajo lock                   |

Errores (códigos, sin texto): `CATEGORY_NOT_FOUND` (404; ajena = inexistente), `CATEGORY_NAME_TAKEN` (409, `details.conflict`), `CATEGORY_LIMIT_REACHED` (409), `CATEGORY_KIND_IN_USE` (409, `details.counts`), `CATEGORY_NOT_ALLOWED` (destino de reasignación inválido), `CATEGORY_NOT_EDITABLE` (catálogo/sistema, 403), `INVALID_ID_FORMAT`.
`POST /import/template` gana `newCategories?: {name, kind}[]`; respuesta de preview cuenta `categoriesToCreate`.
