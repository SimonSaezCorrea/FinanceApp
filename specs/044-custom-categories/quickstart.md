# Quickstart — validar 044

Prerrequisitos: `pnpm install`, Docker. API: `pnpm test:integration:local test/e2e/domains/category test/integration/domains/category`. Web: `pnpm --filter @finance/web exec vitest run src/domains/categories src/domains/reference src/i18n`.

1. Crear «Mascota» (ícono, gastos) con `POST /categories`; aparece en `GET /categories` solo de esa persona (segunda cuenta no la ve; usar su id en un movimiento ⇒ `CATEGORY_NOT_FOUND`).
2. Registrar un gasto con ella; un ingreso la rechaza (`CATEGORY_NOT_ALLOWED`); crear otra con nombre «food» ⇒ `CATEGORY_NAME_TAKEN` (conflicto catálogo); la 31ª ⇒ `CATEGORY_LIMIT_REACHED`.
3. `deletion-impact` cuenta el movimiento; `DELETE` con `replaceWith` = «Comida» deja el movimiento en «Comida"; repetir con la misma `Idempotency-Key` devuelve lo mismo; 6 DELETE concurrentes ⇒ una sola reasignación.
4. Cambiar a «solo ingresos» una categoría con un gasto ⇒ `CATEGORY_KIND_IN_USE`.
5. Web: en «Nuevo movimiento» escribir monto, abrir selector → «+ Nueva categoría» → guardar: queda elegida y el monto intacto; la sección /categories lista propias con conteo y el catálogo sin acciones.
6. Plantilla: exportar con datos y reimportar un archivo con una categoría nueva ⇒ se crea; borrar cuenta elimina las propias.
