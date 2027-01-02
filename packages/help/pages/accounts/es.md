---
title: Cuentas
description: Crea tus cuentas y tarjetas, revisa sus saldos y cupos, y genera y paga la facturación de tu tarjeta de crédito.
---

## Para qué sirve {#purpose}

En Cuentas registras dónde está tu plata y dónde está tu deuda: cuenta corriente, cuenta vista, ahorro, prepago, efectivo y tarjetas de crédito. Cada movimiento que anotas mueve el saldo o el cupo de su cuenta, así que lo que ves aquí siempre está al día.

## Qué ves {#overview}

![La lista de cuentas con su saldo y el resumen de patrimonio](shot:accounts/list)

Arriba, tu patrimonio neto con sus partes: activos, deuda de tarjetas y deudas. Abajo, una tarjeta por cuenta con su saldo, o con el cupo usado si es una tarjeta de crédito. Toca una cuenta para ver su detalle.

## Cómo se hace {#how}

### Crear una cuenta {#create}

1. Toca **Nueva cuenta**.
2. Elige el tipo: corriente, vista, ahorro, prepago, tarjeta de crédito o efectivo.
3. Escribe el nombre, la institución, la moneda y el saldo inicial. Una cuenta corriente, vista o de ahorro pide su número.
4. Para una tarjeta de crédito, indica el cupo y cuánto tienes usado hoy.
5. Guarda. Puedes cambiar casi todo después.

### Ver los movimientos de una cuenta {#movements}

En el detalle de una cuenta, la pestaña **Movimientos** lista solo los de esa cuenta. Puedes filtrarlos por tarjeta y registrar uno nuevo desde ahí.

### Tarjetas de una cuenta {#cards}

Una cuenta corriente, vista o de ahorro puede tener tarjetas de débito; una prepago, tarjetas prepago; una cuenta de tarjeta de crédito, tarjetas de crédito.

- La primera tarjeta de crédito es la **principal**: usa todo el cupo de la cuenta.
- Las **adicionales** comparten ese cupo o tienen un tope propio dentro de él.
- Toca una tarjeta para ver su detalle, editarla o marcarla como principal.

### Facturación de la tarjeta de crédito {#billing}

![La pestaña Facturación con el período abierto y los períodos anteriores](shot:accounts/billing)

1. En el detalle de la tarjeta, abre la pestaña **Facturación**.
2. Toca **Generar facturación** y escribe las fechas de tu estado de cuenta: inicio, cierre y fecha de pago.
3. Para pagar, toca **Pagar facturación** en el período, elige la cuenta desde la que pagas y el monto: total, mínimo u otro.
4. Si pagas menos del total, lo que falta pasa a la próxima facturación.

También puedes **Prepagar** el período abierto antes de que cierre, y **Deshacer pago** si te equivocaste. Al prepagar eliges de dónde se descuenta: **Esta facturación** o **La siguiente**. Elige la siguiente si tienes un PAC, porque el banco cobra completa la facturación actual; el abono se descuenta cuando generas la facturación.

### Que la tarjeta se pague sola {#autopay}

Si tienes contratado el pago automático (PAC) con tu banco, mifik puede registrar el pago por ti.

1. En **Facturación**, toca **Activar** junto a «Pago automático» y elige la cuenta de origen.
2. En la fecha de pago, mifik registra el total de la facturación. No mueve dinero real.
3. Si algo no resulta, lo ves en **Requiere atención** del Panel con el motivo, y mifik lo intenta de nuevo.

Abre una facturación para elegir **No pagar sola esta vez** o **Volver a pagar sola**. Si usas **Deshacer pago**, esa facturación no se paga de nuevo sola. Las facturaciones en otra moneda se pagan siempre a mano.

### Corregir una facturación ya cerrada {#correct}

Si anotas un gasto con fecha de una facturación cerrada, mifik te pregunta si el banco lo cobró en esa o si va en la próxima. Si lo cobró en una que ya pagaste, se corrigen el total, el pago y el saldo de la cuenta de origen.

Si no sabes qué falta, abre la facturación y toca **Cuadrar con el banco**: escribe cuánto te cobró y verás la diferencia. Desde ahí puedes anotar lo que falta.

### Editar o eliminar una cuenta {#edit}

Desde el detalle, **Editar** abre el formulario de la cuenta. Al eliminarla eliges qué se va con ella: sus movimientos, planes de cuotas, gastos fijos o aportes. La cuenta de efectivo siempre existe: la última no se puede eliminar.

## Conviene saber {#good-to-know}

- Una compra con tarjeta de crédito no baja el saldo de tu cuenta: sube el cupo usado. La plata sale una sola vez, al pagar la facturación.
- Una cuenta prepago nunca queda en negativo.
- Si declaras una línea de sobregiro, un gasto que la pase se rechaza.

## Relacionado {#related}

- [Movimientos](help:transactions)
- [Cuotas](help:installments)
- [Importar](help:import)
