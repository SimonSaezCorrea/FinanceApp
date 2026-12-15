# Feature Specification: Categorías personalizadas con ícono propio

**Feature Branch**: `044-custom-categories`

**Created**: 2026-12-13

**Status**: Draft

**Input**: User description: "Categorías personalizadas con ícono propio: cada persona crea sus propias categorías de movimientos con nombre e ícono elegido de un set fijo, para gastos, ingresos o ambos; las edita y elimina (reasignando lo que las usa); se gestionan en una sección «Categorías» y desde el selector de un movimiento."

## Clarifications

### Session 2026-12-13

- Q: ¿Dónde se ofrece «+ Nueva categoría»? → A: En todos los selectores de categoría (movimiento, cuota y gasto fijo).
- Q: ¿Qué pasa con las categorías propias en la plantilla de importación/exportación? → A: La exportación las escribe por nombre y la importación crea la categoría propia cuando el nombre no existe (entra en alcance).
- Q: ¿En qué idioma se compara un nombre duplicado contra el catálogo? → A: En español e inglés a la vez.

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Crear una categoría propia y usarla (Priority: P1)

Una persona necesita una categoría que el catálogo no tiene (por ejemplo «Mascota», «Gimnasio» o, para ingresos, «Freelance»). La crea con un nombre, un ícono elegido de un set fijo y el tipo de movimiento al que sirve (gastos, ingresos o ambos). Desde ese momento la ve y la elige como cualquier otra categoría al registrar un movimiento, una cuota o un gasto fijo.

**Why this priority**: es el valor central: hoy nadie puede agregar categorías y un catálogo único no cubre la vida real de cada persona. Sin esto la funcionalidad no existe.

**Independent Test**: crear la categoría «Mascota» (ícono de mascota, solo gastos), registrar un gasto con ella y ver el movimiento con su nombre e ícono; comprobar que no aparece al registrar un ingreso.

**Acceptance Scenarios**:

1. **Given** una persona sin categorías propias, **When** crea «Mascota» con un ícono y tipo «gastos», **Then** la categoría queda guardada y aparece en el selector de categoría de un gasto, con su ícono.
2. **Given** la categoría «Mascota» de tipo gastos, **When** la persona registra un ingreso, **Then** «Mascota» no se ofrece en el selector.
3. **Given** una categoría de tipo «ambos», **When** la persona registra un gasto o un ingreso, **Then** se ofrece en los dos selectores.
4. **Given** una categoría propia creada, **When** la persona la usa en un movimiento, una cuota o un gasto fijo, **Then** ese registro muestra su nombre e ícono en todas las pantallas donde hoy aparece una categoría (lista de movimientos, detalle, resúmenes del Panel, filtros, cuotas, gastos fijos).
5. **Given** una categoría propia, **When** otra persona usa la app, **Then** no la ve ni puede usarla.

---

### User Story 2 - Crear una categoría sin salir del formulario (Priority: P2)

Mientras registra un movimiento, la persona se da cuenta de que le falta una categoría. Desde el propio selector elige «+ Nueva categoría», la crea (nombre, ícono, tipo) y vuelve al formulario con la categoría ya seleccionada, sin perder lo que había escrito.

**Why this priority**: elimina la fricción de abandonar el formulario; es el momento exacto en que se descubre la necesidad. Se puede entregar después de la P1 porque la gestión por pantalla ya cubre el caso.

**Independent Test**: abrir «Nuevo movimiento», llenar monto y descripción, crear una categoría desde el selector y comprobar que queda elegida y que el resto del formulario sigue intacto.

**Acceptance Scenarios**:

1. **Given** el formulario de movimiento con datos ya escritos, **When** la persona crea una categoría desde el selector, **Then** vuelve al formulario con la categoría seleccionada y sus datos intactos.
2. **Given** el formulario de un gasto, **When** crea una categoría desde el selector, **Then** el tipo propuesto es el del movimiento que está registrando.

---

### User Story 3 - Editar y eliminar mis categorías (Priority: P2)

La persona mantiene su lista: puede cambiar el nombre, el ícono y el tipo de una categoría propia, y eliminarla. Al eliminar una categoría que ya se usa, el diálogo informa cuántos movimientos, cuotas, gastos fijos y plantillas de movimiento la usan y permite **reasignarlos a otra categoría** o **dejarlos sin categoría**, antes de confirmar.

**Why this priority**: sin esto la lista solo crece y un error de tipeo no tiene arreglo; pero la creación (P1) ya entrega valor por sí sola.

**Independent Test**: tener una categoría con movimientos, renombrarla y ver el cambio reflejado en esos movimientos; luego eliminarla eligiendo reasignar a otra categoría y comprobar que los movimientos pasan a ella sin pérdida de datos.

**Acceptance Scenarios**:

1. **Given** una categoría propia con movimientos, **When** la persona cambia su nombre o ícono, **Then** todos los registros que la usan muestran el cambio.
2. **Given** una categoría propia en uso, **When** inicia su eliminación, **Then** el diálogo muestra cuántos movimientos, cuotas y gastos fijos la usan y ofrece «reasignar a…» (otra categoría compatible) o «dejar sin categoría».
3. **Given** el diálogo de eliminación con «reasignar a Comida», **When** confirma, **Then** la categoría desaparece y todo lo que la usaba queda en «Comida».
4. **Given** una categoría propia sin uso, **When** la elimina, **Then** se elimina sin pasos adicionales.
5. **Given** una categoría de tipo «ambos» usada por un ingreso, **When** la persona intenta cambiarla a «solo gastos», **Then** se le explica que no es posible mientras tenga ingresos asociados y se le ofrece reasignarlos o mantener el tipo.

---

### User Story 4 - Ver y gestionar todas mis categorías en un solo lugar (Priority: P3)

Existe una sección «Categorías» en Configuración que lista las categorías propias (nombre, ícono, tipo, cuántos registros la usan) y permite crear, editar y eliminar. Las categorías del catálogo se muestran como referencia de solo lectura, para saber cuáles ya existen antes de crear una nueva.

**Why this priority**: da orden y visibilidad, pero las acciones esenciales ya funcionan desde el selector y los diálogos.

**Independent Test**: abrir la sección, ver las propias con su conteo de uso y las del catálogo sin acciones de edición.

**Acceptance Scenarios**:

1. **Given** una persona con categorías propias, **When** abre la sección «Categorías», **Then** ve cada una con su ícono, tipo y cuántos registros la usan, con acciones de editar y eliminar.
2. **Given** la misma sección, **When** mira las categorías del catálogo, **Then** las ve con su ícono y nombre pero sin editar, ocultar ni eliminar.

---

### Edge Cases

- **Nombre repetido**: no se permite un nombre igual (sin distinguir mayúsculas ni tildes) a otra categoría propia de la persona ni a una del catálogo en español o en inglés; se le dice cuál es el conflicto.
- **Nombre vacío o demasiado largo**: se rechaza con un mensaje claro; hay un largo máximo razonable.
- **Tope por persona**: al llegar a 30 categorías propias no puede crear otra y se le explica que debe eliminar alguna.
- **Eliminar con reasignación**: las opciones de reasignación solo incluyen categorías compatibles con el tipo de todo lo que se reasigna (no se ofrece una categoría «solo ingresos» para gastos). Si un mismo diálogo mezcla gastos e ingresos, la reasignación debe ser a una categoría de tipo «ambos» o se elige «sin categoría».
- **Registros históricos y filtros**: los filtros por categoría incluyen las propias; una categoría eliminada deja de aparecer como filtro, y lo reasignado aparece bajo su nueva categoría.
- **Eliminar la cuenta de la persona**: sus categorías propias se eliminan junto con el resto de sus datos.
- **Idioma**: el nombre de una categoría propia se muestra tal como se escribió, sin traducción, en cualquier idioma de la app (verificado con la app en español e inglés).
- **Descargar mis datos**: la descarga de datos personales incluye las categorías propias.
- **Plantilla Excel de importación/exportación** (distinta de las plantillas de movimiento): la exportación escribe las categorías propias por nombre; al importar, un nombre que no es del catálogo ni una propia existente crea la categoría propia (tipo según el movimiento: gastos o ingresos), respetando el tope de 30 y la regla de nombres; si el tope se alcanza, la fila se informa como problema y el resto no se ve afectado.
- **Doble envío**: crear o eliminar dos veces por un reintento no duplica la categoría ni reasigna dos veces.

## Requirements _(mandatory)_

### Functional Requirements

- **FR-001**: Las personas MUST poder crear una categoría propia indicando nombre, ícono (de un set fijo) y tipo de movimiento: gastos, ingresos o ambos.
- **FR-002**: Las categorías propias MUST ser privadas: solo su dueña las ve, las lista y puede asignarlas; una categoría ajena nunca se ofrece ni se acepta.
- **FR-003**: El selector de categoría de movimientos, cuotas y gastos fijos MUST ofrecer las categorías del catálogo y las propias, filtradas por el tipo del registro, de la misma forma.
- **FR-004**: Las personas MUST poder editar nombre, ícono y tipo de una categoría propia; el cambio MUST reflejarse en todos los registros que la usan.
- **FR-005**: El sistema MUST impedir cambiar el tipo de una categoría propia a uno incompatible con registros que ya la usan, explicando el motivo y ofreciendo reasignar.
- **FR-006**: Las personas MUST poder eliminar una categoría propia. Si está en uso, el diálogo MUST informar cuántos movimientos, cuotas y gastos fijos la usan y permitir reasignarlos a otra categoría compatible o dejarlos sin categoría, antes de confirmar.
- **FR-007**: La eliminación con reasignación MUST ser atómica: o se reasigna todo y se elimina, o no cambia nada; y MUST ser segura ante reintentos.
- **FR-008**: El sistema MUST rechazar nombres vacíos, demasiado largos o duplicados (sin distinguir mayúsculas ni tildes) respecto de las categorías propias de la persona y del catálogo.
- **FR-009**: Cada persona MUST tener un tope de 30 categorías propias; alcanzado el tope no puede crear más y se le informa.
- **FR-010**: El nombre y el ícono de una categoría propia MUST verse igual que los del catálogo en todas las pantallas donde aparece una categoría (movimientos, detalle, resúmenes del Panel, filtros, cuotas, gastos fijos).
- **FR-011**: La app MUST ofrecer una sección «Categorías» en Configuración para crear, editar, eliminar y ver el uso de las propias, y mostrar el catálogo como referencia de solo lectura.
- **FR-012**: El selector de categoría MUST incluir «+ Nueva categoría», que crea la categoría sin salir del formulario, la deja seleccionada y conserva lo ya escrito.
- **FR-013**: Las categorías del catálogo MUST permanecer sin cambios y no ser editables, ocultables ni eliminables por las personas.
- **FR-014**: Las categorías propias MUST eliminarse junto con el resto de los datos cuando la persona elimina su cuenta, y MUST incluirse en la descarga de sus datos personales.
- **FR-015**: Los filtros por categoría MUST incluir las categorías propias.
- **FR-016**: «+ Nueva categoría» MUST estar disponible en todos los selectores de categoría (movimiento, cuota y gasto fijo) con el mismo comportamiento.
- **FR-017**: La plantilla de importación MUST exportar las categorías propias por nombre y, al importar, crear la categoría propia cuando el nombre no exista, sujeto a las reglas de nombre y tope (FR-008, FR-009).

### Key Entities

- **Categoría propia**: categoría creada por una persona. Tiene nombre (el que escribió), ícono (de un set fijo), tipo de movimiento al que sirve (gastos, ingresos o ambos) y pertenece a una sola persona. Convive con el catálogo global.
- **Categoría del catálogo**: categoría predefinida, común a todas las personas, de solo lectura; su nombre depende del idioma.
- **Registro categorizado**: movimiento, cuota (plan de cuotas), gasto fijo o plantilla de movimiento que referencia una categoría (del catálogo o propia), o ninguna.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: Una persona crea una categoría propia y la usa en un movimiento en menos de 30 segundos, sin salir del formulario de registro.
- **SC-002**: El 100% de las pantallas donde hoy se muestra una categoría muestran también las propias con su nombre e ícono (sin textos o íconos por defecto).
- **SC-003**: Al eliminar una categoría en uso con reasignación, el 100% de los registros afectados conserva todos sus datos y queda bajo la nueva categoría (o sin categoría, si así se eligió); ninguno queda apuntando a una categoría inexistente.
- **SC-004**: Ninguna persona puede ver, listar ni asignar categorías propias de otra (verificado con pruebas de aislamiento sobre todas las operaciones).
- **SC-005**: Un reintento o doble envío de crear o eliminar nunca produce categorías duplicadas ni reasignaciones dobles.
- **SC-006**: Con 30 categorías propias, los selectores y la lista de movimientos siguen respondiendo con la misma fluidez percibida que hoy.

## Assumptions

- El set de íconos es fijo y propio de la app (como el de las metas de ahorro, ampliado a los usos de categorías); no se suben imágenes.
- El tope de 30 categorías propias por persona es un valor inicial razonable y puede ajustarse sin cambiar el comportamiento.
- Una categoría propia solo tiene nombre en un idioma (el que escribió la persona); no se traduce.
- La comparación de nombres duplicados ignora mayúsculas y tildes y se hace contra el nombre del catálogo en español e inglés.
- La comparación de nombres de la plantilla usa las mismas reglas que el resto (sin mayúsculas ni tildes).
- Las categorías de sistema usadas por la app (ahorro, deudas, pagos de facturación, etc.) no se ofrecen para elegir y no cambian.
- No hay color propio, renombrar ni ocultar categorías del catálogo, fusionar ni compartir categorías en esta versión.
