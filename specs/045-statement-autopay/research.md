# Research: Pago automático y corrección de facturaciones

## R1 — Dónde vive la configuración

**Decisión**: dos columnas nuevas en `billing-settings`: `autoPayFromAccountId` (FK → `bank-account`, `SetNull`) y `autoPaySince`. Activo ⇔ `autoPaySince != null`; con origen nulo significa «elige otra cuenta». Solo las escribe un comando propio, nunca `BankAccount.saveWithTx`.
**Por qué**: ese guardado reescribe la configuración desde una copia leída antes, y podría reactivar o apagar el pago automático. `paymentMethod: AUTOMATIC` ya se acepta en el contrato sin cuenta de origen: no sirve como interruptor y queda como estaba.
**Descartado**: tabla propia (1:1 con una tabla que ya es 1:1).

## R2 — Quién paga

**Decisión**: un comando de sistema (`PayDueStatementsCommand`, cron 09:20, 15:20 y 21:20 de Chile) busca candidatas y despacha `PayCreditStatementCommand` por cada una, con la marca interna `automatic`. El manejador de pago, con la facturación ya bloqueada, vuelve a comprobar que corresponde (activo, misma cuenta, no excluida, día llegado).
**Por qué**: un solo camino de pago = mismos efectos que a mano (FR-005). El bloqueo y el estado pagado dan «una sola vez» (FR-007).
**Clave de idempotencia**: nueva en cada intento. Una clave fija respondería con el pago viejo después de deshacer y volver a incluir, y nunca pagaría.

## R3 — Qué día es «la fecha de pago»

**Decisión**: se compara el día calendario de Chile de `dueDate` con el de hoy, nunca el instante. `dueDate` se guarda como fin del día: comparando instantes se pagaría un día tarde. El pago se fecha a las 12:00 UTC de ese día, como los gastos fijos (mismo día en Chile todo el año y ya pasado cuando corre la revisión).

## R4 — Excluir, reincorporar y vencidas antes de activar

**Decisión**: `CreditStatement.autoPayMode`: `null` (sigue la configuración), `EXCLUDED`, `INCLUDED`. Sin modo, solo se paga si vence el día de la activación o después. `INCLUDED` ignora esa fecha: la persona lo pidió. Deshacer un pago pone `EXCLUDED` dentro del agregado (`undoPayment`), así vale para las dos vías.

## R5 — Fallos

**Decisión**: `autoPayError` guarda el código, escrito fuera de la transacción fallida con una actualización condicional (sin pagar y no excluida). Se limpia al pagar, excluir o reincorporar, cambiar la configuración o las fechas. «Nada que pagar», «ya pagada» y «ya no corresponde» no son fallos. El aviso de cuenta en negativo se deriva (pago automático reciente y saldo actual bajo cero), no se guarda.

## R6 — La pregunta la hace el servidor

**Decisión**: sin respuesta, la API contesta `409 STATEMENT_ANSWER_REQUIRED` con `details.questions`; la web pregunta y reenvía con `statementAnswers` y una clave de idempotencia nueva. La regla vive en un solo lugar, y una web nueva contra una API vieja simplemente no pregunta. El gasto fijo que se registra solo no puede responder: queda en el período abierto, como hoy, sin fijarlo.

Se pregunta solo si el código de hoy no lo enlazaría ya a esa facturación: una generada con cierre futuro sigue recibiendo sus movimientos sin preguntar. Editar descripción o categoría nunca pregunta.

**Fuera**: traspasos hacia la tarjeta (son pagos) y facturaciones traspasadas a otra moneda (terminales): igual que hoy.

## R7 — Aritmética de la corrección

Con la facturación bloqueada: nuevo total = `totalFor(suma enlazada + delta del movimiento, cuotas)`, y luego `syncAmount`. La persona confirma `expectedTotal`; si no coincide, `STATEMENT_CHANGED`. Eso hace seguro reintentar `PATCH` y `DELETE` (Principio VII).

| Facturación                      | Cupo         | Pago y cuenta de origen           | Arrastre                                      |
| -------------------------------- | ------------ | --------------------------------- | --------------------------------------------- |
| Cerrada sin pagar                | contribución | –                                 | –                                             |
| Pagada completa por la app       | 0            | `paidDelta`                       | –                                             |
| Pagada por menos                 | contribución | –                                 | delta; rechazo si la siguiente está liquidada |
| Importada como pagada            | contribución | –                                 | –                                             |
| Pagada completa, **otra moneda** | 0            | solo la liquidación, no los pesos | –                                             |

- Editar o eliminar saltaba el cupo para toda facturación pagada; era correcto solo en la segunda fila.
- Si el total quedara por debajo de lo ya pagado, o en cero, se rechaza con `STATEMENT_CORRECTION_TOO_LOW`: primero hay que deshacer el pago.
- Un gasto incluido en una facturación pagada completa no ocupa cupo, así que no se compara contra el límite.
- En otra moneda se conserva la regla de «Sincronizar»: los pesos que salieron son un hecho que la app no puede recalcular. El diálogo lo dice.

## R8 — «Va en la próxima» sobrevive a las sincronizaciones

**Decisión**: `Transaction.statementPinned`. Para la ventana de fechas de una facturación S cuentan los movimientos de la ventana que no están fijados (o cuyo enlace se perdió), más los fijados enlazados a S. Re-enlazar nunca mueve uno fijado. Sin la segunda parte, sincronizar la facturación que **recibió** el gasto lo perdería, porque su fecha queda fuera de su ventana.

## R9 — Orden de bloqueo

Facturaciones (por id) → la que recibió el arrastre → cuentas, todas juntas (`assertAccountEffectsLocked`) → escrituras.

## R10 — Importar

La cartola pregunta una vez por facturación afectada y corrige una vez por facturación. La plantilla mifik queda como hoy (sus filas van al período abierto): tiene su propia vista previa y se anota en `docs/PENDING.md`.
