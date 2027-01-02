# Feature Specification: Pago automático de la tarjeta y corrección de facturaciones

**Feature Branch**: `045-statement-autopay`

**Created**: 2027-01-01

**Status**: Draft

**Input**: User description: "Pago automático (PAC) de la facturación de una tarjeta de crédito: al llegar la fecha de pago mifik registra solo el pago del total desde la cuenta elegida. Contemplando que pueda modificarse, arreglar la facturación por falta de egresos que no se registraron, etc."

## Clarifications

### Session 2027-01-01

- Q: Se anota un gasto olvidado con fecha de una facturación ya pagada, ¿qué hace mifik? → A: Pregunta al guardar si el banco lo cobró en ese pago (se corrige la facturación y su pago) o si va en la siguiente (queda en el período abierto).
- Q: El banco cobró más que lo que suman los movimientos, ¿cómo se arregla? → A: Se exigen los gastos que faltan; nunca se paga más que lo que suman los movimientos.
- Q: La cuenta de origen no tiene saldo suficiente el día de pago, ¿qué hace? → A: Sigue las reglas de esa cuenta para un gasto normal: si puede quedar en negativo, se paga y se avisa; si no, no se paga, queda el motivo y se reintenta.
- Q: ¿Qué monto paga el pago automático? → A: Solo el total de la facturación.

## User Scenarios & Testing _(mandatory)_

### User Story 1 - La tarjeta se paga sola (Priority: P1)

Una persona tiene contratado el pago automático de su tarjeta (PAC) con el banco. En la cuenta de la tarjeta activa «Se paga sola» y elige la cuenta de origen. Cuando llega la fecha de pago de cada facturación, mifik registra el pago del total, con los mismos efectos que si lo hubiera registrado a mano: un gasto en la cuenta de origen, un abono en la tarjeta, el cupo liberado y la facturación pagada.

**Why this priority**: es el valor central. Hoy el banco cobra solo y la persona igual tiene que entrar a registrar el pago; si se olvida, su saldo y su cupo quedan mal.

**Independent Test**: activar el pago automático, dejar que una facturación llegue a su fecha de pago y comprobar que queda pagada una sola vez, con sus dos movimientos, el saldo y el cupo correctos.

**Acceptance Scenarios**:

1. **Given** una tarjeta con pago automático desde la cuenta corriente y una facturación de $300.000 que vence hoy, **When** mifik revisa los pagos del día, **Then** la facturación queda pagada, la cuenta corriente baja $300.000, el cupo usado baja $300.000 y los dos movimientos llevan la fecha de pago.
2. **Given** la misma tarjeta con un prepago de $100.000 ya abonado a esa facturación, **When** llega la fecha, **Then** se pagan los $200.000 que faltan.
3. **Given** una facturación que la persona ya pagó a mano, **When** llega la fecha, **Then** no se registra otro pago.
4. **Given** una facturación generada y aún no vencida, **When** la persona la mira, **Then** lee «Se paga sola el 5 ago desde Cuenta Corriente».
5. **Given** la tarjeta tiene facturaciones vencidas sin pagar, **When** la persona activa el pago automático, **Then** mifik avisa que esas no se pagarán solas y que debe resolverlas a mano.
6. **Given** un pago registrado solo, **When** la persona abre la facturación o cualquiera de sus dos movimientos, **Then** se indica que fue un pago automático.

---

### User Story 2 - Anotar un gasto que faltó en una facturación cerrada (Priority: P1)

Después del pago, la persona descubre un gasto que nunca anotó. Lo registra con su fecha real, que cae dentro de una facturación ya cerrada. Antes de guardar, mifik le pregunta a qué facturación pertenece y le muestra qué cambiará con cada respuesta.

**Why this priority**: con el pago automático nadie revisa el monto antes de pagar, así que los gastos olvidados aparecerán después. Hoy ese gasto cae en el período abierto sin aviso, y la facturación pagada queda por un monto distinto al que cobró el banco.

**Independent Test**: con una facturación pagada en $300.000, anotar un gasto de $20.000 con fecha de ese período, elegir cada respuesta y comprobar los montos resultantes.

**Acceptance Scenarios**:

1. **Given** una facturación pagada en $300.000, **When** la persona anota un gasto de $20.000 con fecha de ese período, **Then** ve la pregunta con dos respuestas: «El banco me cobró $320.000» y «Va en la próxima facturación».
2. **Given** esa pregunta, **When** elige que el banco lo cobró, **Then** el gasto queda en esa facturación, el total y el pago pasan a $320.000 en los dos movimientos, la cuenta de origen baja $20.000 más y el cupo usado queda igual que antes de anotar el gasto.
3. **Given** esa pregunta, **When** elige la próxima facturación, **Then** el gasto conserva su fecha, queda en el período abierto, suma $20.000 al cupo usado y la facturación pagada no cambia.
4. **Given** esa pregunta, **When** la cierra sin responder, **Then** nada se guarda y el formulario conserva lo escrito.
5. **Given** una facturación cerrada pero aún sin pagar, **When** la persona anota un gasto con fecha de ese período, **Then** ve la misma elección y, si pertenece a ella, sube el total que se pagará.
6. **Given** un gasto que ya está en una facturación pagada, **When** la persona cambia su monto o lo elimina, **Then** mifik pregunta si el pago del banco también fue distinto: si dice que sí, corrige el pago; si dice que no, no permite el cambio y explica por qué.
7. **Given** una corrección que la cuenta de origen no puede cubrir según sus reglas, **When** la persona la confirma, **Then** no se guarda nada y se explica el motivo.

---

### User Story 3 - Cambiar, deshacer o saltarse un pago automático (Priority: P2)

La persona mantiene el control: puede cambiar la cuenta de origen, desactivar el pago automático, saltarse solo una facturación, o deshacer un pago que mifik registró y que en la realidad no ocurrió.

**Why this priority**: un automatismo que no se puede corregir no es confiable, pero requiere que la historia 1 exista.

**Independent Test**: deshacer un pago automático y comprobar que todo vuelve a su estado anterior y que no se paga de nuevo al día siguiente.

**Acceptance Scenarios**:

1. **Given** un pago automático registrado, **When** la persona lo deshace desde la facturación o eliminando uno de sus movimientos, **Then** se revierten los mismos efectos que al deshacer un pago a mano y esa facturación no vuelve a pagarse sola.
2. **Given** una facturación con el pago automático deshecho, **When** la persona elige «Volver a pagar sola», **Then** se paga en la siguiente revisión si ya venció, o en su fecha de pago si no.
3. **Given** una facturación pendiente, **When** la persona elige «No pagar sola esta vez», **Then** esa queda para pago manual y las siguientes siguen pagándose solas.
4. **Given** una facturación pendiente, **When** la persona cambia la cuenta de origen de la tarjeta, **Then** esa facturación se pagará desde la cuenta nueva y los pagos ya registrados no cambian.
5. **Given** el pago automático activo, **When** la persona lo desactiva, **Then** no se registra ningún pago más y los anteriores se mantienen.
6. **Given** una facturación pendiente, **When** la persona cambia su fecha de pago, **Then** el pago automático usa la fecha nueva.

---

### User Story 4 - Enterarse cuando algo no salió bien (Priority: P2)

Si el pago no se pudo registrar, o dejó la cuenta en negativo, la persona lo ve al entrar a mifik, con el motivo y el paso para resolverlo.

**Why this priority**: sin aviso, un pago que falla es peor que no tener pago automático, porque la persona cree que está resuelto.

**Independent Test**: configurar una cuenta prepago sin saldo como origen, dejar vencer la facturación y comprobar el aviso, el reintento y que desaparece al resolverse.

**Acceptance Scenarios**:

1. **Given** una cuenta de origen que no puede quedar en negativo y no tiene saldo, **When** llega la fecha de pago, **Then** no se registra nada, la facturación muestra el motivo y el Panel la incluye en «Requiere atención».
2. **Given** ese pago fallido, **When** la persona repone el saldo, **Then** el pago se registra en la siguiente revisión, con la fecha de pago original, y el aviso desaparece.
3. **Given** una cuenta corriente sin límite de sobregiro declarado y con saldo insuficiente, **When** llega la fecha, **Then** el pago se registra y se avisa que la cuenta quedó en negativo.
4. **Given** que la cuenta de origen se desactivó o se eliminó, **When** llega la fecha, **Then** no se registra el pago y se pide elegir otra cuenta.

---

### User Story 5 - Cuadrar la facturación con lo que cobró el banco (Priority: P3)

El estado de cuenta del banco dice $320.000 y en mifik suman $300.000. La persona escribe el monto del banco y mifik le muestra cuánto falta. Desde ahí anota los gastos que faltan, uno tras otro, y ve bajar la diferencia hasta llegar a cero.

**Why this priority**: la historia 2 ya permite corregir gasto por gasto; esto ayuda a encontrar lo que falta y a saber cuándo terminó.

**Independent Test**: escribir un monto mayor que el total, anotar dos gastos desde ahí y comprobar que la diferencia llega a cero y que el pago queda por el monto del banco.

**Acceptance Scenarios**:

1. **Given** una facturación de $300.000, **When** la persona escribe que el banco cobró $320.000, **Then** ve «Faltan $20.000 por anotar» y la lista de movimientos de ese período para compararla.
2. **Given** esa diferencia, **When** anota un gasto de $15.000 desde ahí, **Then** el gasto queda en esa facturación sin volver a preguntar a cuál pertenece, y la diferencia baja a $5.000.
3. **Given** que el banco cobró menos que la suma en mifik, **When** escribe ese monto, **Then** ve cuánto sobra, para revisar si hay un gasto repetido o que corresponde a la próxima facturación.
4. **Given** una diferencia sin resolver, **When** la persona sale, **Then** ningún monto de la facturación ni del pago cambió por haber escrito el monto del banco.

### Edge Cases

- **Dos revisiones a la vez, o un pago a mano justo en ese momento**: se registra un solo pago.
- **mifik no pudo revisar durante varios días**: al volver, paga las facturaciones pendientes que vencieron con el pago automático ya activo, cada una con su fecha de pago.
- **Facturación sin nada que pagar** (prepagada por completo o con saldo a favor): no se crean movimientos y no aparece como vencida.
- **Gastos en cuotas**: las cuotas cobradas por esa facturación quedan pagadas, igual que con un pago a mano.
- **Facturación en otra moneda** (por ejemplo, dólares): no se paga sola. Se ve como pendiente y se avisa que requiere pago manual, porque mifik no sabe cuántos pesos cobró el banco.
- **Prepago a «La siguiente»**: sigue sin rebajar la facturación actual, que se paga completa.
- **Facturación pagada a mano por menos del total**: si aparece un gasto olvidado que el banco incluyó, el pago no cambia y la diferencia se suma a lo que pasó a la siguiente facturación.
- **La facturación siguiente, que recibió ese saldo, ya está pagada**: la corrección se rechaza con el motivo, sin reescribir un pago posterior.
- **Facturación importada como pagada, sin movimiento de pago**: el gasto puede incorporarse y corrige su total, sin crear ni mover un pago.
- **Gasto con fecha de un período anterior a la primera facturación registrada**: no hay facturación que corregir; se comporta como hoy.
- **Devolución o abono olvidado** con fecha de una facturación cerrada: misma pregunta, con el efecto inverso.
- **Varios gastos olvidados importados desde un archivo**: la pregunta se hace una sola vez por facturación afectada, no una por fila.

## Requirements _(mandatory)_

### Functional Requirements

**Configuración**

- **FR-001**: La persona MUST poder activar y desactivar el pago automático en cada cuenta de tarjeta de crédito, y elegir la cuenta de origen. Parte desactivado.
- **FR-002**: La cuenta de origen MUST ser de la misma persona, estar activa, tener la misma moneda que la tarjeta y no ser una tarjeta de crédito.
- **FR-003**: Al activarlo, el sistema MUST indicar la próxima facturación que se pagará sola y cuáles, ya vencidas, no se pagarán.
- **FR-004**: Cambiar la cuenta de origen MUST afectar solo a las facturaciones aún sin pagar.

**Pago**

- **FR-005**: En la fecha de pago, el sistema MUST registrar el pago de todo lo que falte por pagar de la facturación, con los mismos efectos que un pago manual total.
- **FR-006**: El pago MUST llevar la fecha de pago de la facturación, aunque se registre después.
- **FR-007**: El sistema MUST registrar como máximo un pago por facturación, aunque la revisión se repita, coincida con otra o con un pago manual.
- **FR-008**: El sistema MUST NOT pagar solas las facturaciones vencidas antes de activar el pago automático, las de otra moneda, las abiertas ni las que la persona excluyó.
- **FR-009**: Cada facturación pendiente MUST mostrar si se pagará sola, cuándo y desde qué cuenta.
- **FR-010**: Un pago registrado solo MUST distinguirse de uno manual en la facturación y en sus movimientos.

**Saldo y fallos**

- **FR-011**: El pago MUST respetar las reglas de saldo de la cuenta de origen, las mismas de un gasto normal. Si deja la cuenta en negativo, MUST avisarlo.
- **FR-012**: Si no se puede registrar, el sistema MUST NOT dejar efectos parciales, MUST mostrar el motivo y MUST reintentar en cada revisión hasta que se pague, se excluya o se desactive.
- **FR-013**: Los pagos fallidos MUST aparecer en «Requiere atención» del Panel con un acceso para resolverlos, y desaparecer al resolverse.
- **FR-014**: El fallo de una tarjeta MUST NOT impedir el pago de las demás.

**Modificar y deshacer**

- **FR-015**: La persona MUST poder deshacer un pago automático por las mismas vías que uno manual, con la misma reversión completa.
- **FR-016**: Una facturación cuyo pago se deshizo MUST quedar excluida del pago automático hasta que la persona la reincorpore.
- **FR-017**: La persona MUST poder excluir una facturación pendiente sin desactivar las siguientes, y reincorporarla.
- **FR-018**: Desactivar el pago automático MUST conservar los pagos ya registrados.

**Gastos olvidados**

- **FR-019**: Al crear un movimiento de la tarjeta con fecha dentro de una facturación cerrada, el sistema MUST preguntar a cuál pertenece antes de guardarlo y mostrar el efecto de cada respuesta.
- **FR-020**: Si pertenece a la facturación pagada, el sistema MUST corregir en una sola operación el total, el pago, sus dos movimientos, el saldo de la cuenta de origen y el cupo.
- **FR-021**: Si va en la próxima, el movimiento MUST conservar su fecha, quedar en el período abierto y no cambiar ninguna facturación cerrada. Una sincronización posterior de la facturación cerrada MUST respetar esa decisión.
- **FR-022**: Editar el monto, la fecha o eliminar un movimiento de una facturación pagada MUST pedir la misma confirmación; el sistema MUST NOT dejar el total y el pago en desacuerdo sin avisar.
- **FR-023**: Si la corrección no se puede aplicar completa, MUST rechazarse completa y explicar el motivo.
- **FR-024**: El pago de una facturación MUST NOT superar la suma de lo que contiene. Para pagar más, la persona debe anotar los gastos que faltan.
- **FR-025**: La persona MUST poder escribir el monto que cobró el banco y ver la diferencia con lo anotado, sin que ese monto cambie nada por sí solo.
- **FR-026**: La persona MUST poder anotar los gastos que faltan desde esa comparación, asignados a esa facturación y sin repetir la pregunta.

**Generales**

- **FR-027**: Toda la información y las acciones MUST limitarse a las cuentas de la propia persona.
- **FR-028**: Todos los textos MUST existir en español e inglés.
- **FR-029**: La guía de uso MUST explicar el pago automático y cómo corregir una facturación.

### Key Entities

- **Pago automático de la tarjeta**: si está activo, desde cuándo y desde qué cuenta se paga. Uno por cuenta de tarjeta de crédito.
- **Facturación**: el período cerrado con su fecha de pago. Suma si fue excluida del pago automático, si se pagó sola y el motivo del último intento fallido.
- **Pago de la facturación**: el gasto en la cuenta de origen y el abono en la tarjeta, que siempre cambian juntos.
- **Pertenencia de un movimiento**: la facturación a la que corresponde, que la persona puede decidir cuando la fecha no basta.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: Con el pago automático activo, una persona no necesita ninguna acción al mes para que su facturación en pesos quede pagada.
- **SC-002**: El 100% de las facturaciones elegibles con saldo suficiente quedan pagadas el mismo día de su fecha de pago.
- **SC-003**: Ninguna facturación recibe dos pagos, incluso con revisiones repetidas o simultáneas.
- **SC-004**: Después de cualquier pago, corrección o reversión, el total de la facturación, su pago, el saldo y el cupo coinciden al peso con sus movimientos.
- **SC-005**: Una persona incorpora un gasto olvidado a una facturación pagada en menos de 1 minuto y sin pasos adicionales fuera del formulario del gasto.
- **SC-006**: El 100% de los pagos que no se pudieron registrar muestran su motivo en el Panel el mismo día.

## Assumptions

- mifik **registra** el pago; no mueve dinero real ni se conecta al banco. Supone que el banco cobró, y la persona corrige si no fue así.
- La fecha de pago es la que la persona ingresó al generar la facturación. mifik no calcula los ciclos de cada banco.
- Quien tenga contratado el mínimo u otro monto no activa esta función y paga a mano.
- El monto del banco (historia 5) sirve para comparar y no se guarda.
- La pregunta de la historia 2 aplica también a facturaciones cerradas sin pagar, porque el pago automático cobraría un total incompleto.
- Activar el pago automático no requiere volver a verificar la identidad: no mueve dinero real y todo se puede deshacer.
- La configuración no viaja en la plantilla de Excel: al reemplazar todos los datos queda desactivada, igual que en los gastos fijos.

## Out of Scope

- Pagar el mínimo o un monto fijo.
- Pago automático de facturaciones en otra moneda.
- Avisos por correo: son la siguiente funcionalidad. Aquí los avisos se ven dentro de mifik.
- Reconocer el cargo del PAC al importar la cartola de la cuenta de origen; ese cargo importado se sumaría al pago ya registrado, como ocurre hoy con los pagos a mano.
- Calcular solo las fechas de cierre y de pago de cada banco.
