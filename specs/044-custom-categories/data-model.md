# Data model — 044

## `category` (extendida)

| Campo       | Tipo                        | Notas                                                |
| ----------- | --------------------------- | ---------------------------------------------------- |
| id          | uuid v7                     | PK                                                   |
| code        | text? único                 | catálogo: obligatorio; propia: NULL                  |
| kind        | `CategoryKind`              | EXPENSE / INCOME / BOTH                              |
| isSystem    | bool                        | siempre false en propias                             |
| sortOrder   | int                         | 0 en propias; el selector las ordena alfabéticamente |
| **userId**  | uuid? FK user, Cascade      | NULL = catálogo global                               |
| **name**    | text? (1–30)                | solo propias                                         |
| **icon**    | text? (enum `categoryIcon`) | solo propias                                         |
| **nameKey** | text?                       | normalizado; único `(userId, nameKey)` parcial       |

CHECK: catálogo (`userId IS NULL AND code IS NOT NULL AND name IS NULL AND icon IS NULL`) XOR propia (`userId IS NOT NULL AND code IS NULL AND name IS NOT NULL AND icon IS NOT NULL AND nameKey IS NOT NULL AND isSystem = false`).

Relaciones sin cambio: `Transaction`, `InstallmentPlan`, `RecurringExpense`, `MovementTemplate` `.categoryId` → `category.id` `SetNull`.

## Reglas

- ≤ 30 propias por persona (`CATEGORY_LIMIT_REACHED`).
- Nombre único por persona (sin mayúsculas/tildes) y distinto de todo nombre de catálogo en es/en (`CATEGORY_NAME_TAKEN`).
- `kind` no puede dejar incompatible a un registro existente (`CATEGORY_KIND_IN_USE`).
- Ciclo de vida: crear → (editar nombre/ícono/tipo)* → eliminar (con reasignación opcional). Sin estado archivado.
- Agregado `CustomCategory` (domain) valida nombre, ícono, tope, unicidad contra los datos que el handler le entrega.
