# Feature Specification: Guía de uso de mifik

**Feature Branch**: `dev` (sin rama propia; el trabajo vive en `dev`)

**Created**: 2026-11-20

**Status**: Draft

**Input**: User description: "Guía de uso de mifik para personas nuevas: una página por sección de la app (Panel, Cuentas, Movimientos, Importar, Cuotas, Deudas, Gastos fijos, Ahorros, Tipos de cambio, Columnas propias, Plantillas, Perfil y Ayuda y sugerencias) que explica para qué sirve, qué se ve, cómo se hacen sus tareas principales, qué conviene saber y con qué se relaciona; en español e inglés, con capturas reales tomadas con datos de demostración. Se lee en el sitio público (sección Ayuda, /es/ayuda/ y /en/help/), en una pantalla de la app ("Cómo usar mifik"), en un panel lateral abierto desde un botón "?" en cada sección, y desde la guía de primeros pasos. Un solo texto para el sitio y la app."

## Clarifications

### Session 2026-11-20

- Q: ¿Tema y tamaño de las capturas? → A: Cuatro variantes por captura (escritorio claro, escritorio oscuro, teléfono claro, teléfono oscuro); se muestra la que coincide con el ancho de pantalla y el tema activo de quien lee.
- Q: ¿Cómo se toman las capturas? → A: Script automático contra la app local con la base de demostración y el usuario demo; un comando genera las cuatro variantes de todas las capturas.
- Q: ¿Dónde va "Cómo usar mifik" en la navegación? → A: Al pie, justo encima de "Ayuda y sugerencias", en barra lateral, barra angosta y "Más" del teléfono.
- Q: ¿Las pantallas secundarias (detalle de cuenta y sus pestañas, subsecciones de Perfil, detalle de columna) tienen "?"? → A: Sí; abre la página de su sección en el apartado que explica esa pantalla.
- Q: ¿Aviso la primera vez que se entra a una sección? → A: Marca suave en el "?" hasta que se abre esa guía; lo abierto se guarda en la cuenta (no en el dispositivo).

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Entender una sección sin salir de ella (Priority: P1)

Una persona nueva está en una sección de la app (por ejemplo, Cuotas) y no sabe qué hacer ahí. Toca el botón "?" del encabezado y, a un costado, se abre la guía de esa sección: para qué sirve, qué está viendo, cómo hacer lo principal y qué conviene saber. La cierra y sigue donde estaba, sin perder lo que tenía abierto ni escrito.

**Why this priority**: es el momento exacto en que aparece la duda. Resolverla ahí, sin navegar, es lo que más reduce el abandono de una persona nueva.

**Independent Test**: entrar a cada sección listada, tocar "?", comprobar que abre la página de esa sección en el idioma de la persona, cerrarla y comprobar que la pantalla quedó igual.

**Acceptance Scenarios**:

1. **Given** una persona en Cuotas, **When** toca "?", **Then** se abre a un costado la guía de Cuotas y la pantalla de Cuotas sigue visible detrás (o debajo, en un teléfono).
2. **Given** la guía abierta, **When** la cierra, **Then** vuelve a la sección en el mismo estado (filtros, scroll, formulario a medio llenar).
3. **Given** una persona con la app en inglés, **When** toca "?", **Then** la guía aparece en inglés.
4. **Given** la guía de una sección abierta, **When** la página menciona otra sección relacionada, **Then** puede abrir la guía de esa otra sección desde el mismo panel, o ir a la sección.
5. **Given** una persona que nunca abrió la guía de Cuotas, **When** entra a Cuotas, **Then** el "?" tiene una marca suave y nada se abre solo; **When** abre esa guía, **Then** la marca desaparece y no vuelve en otro dispositivo.
6. **Given** el detalle de una cuenta en la pestaña Facturación, **When** toca "?", **Then** se abre la guía de Cuentas posicionada en el apartado de facturación.

---

### User Story 2 - Recorrer la guía completa en la app (Priority: P2)

Una persona quiere ver de una vez qué ofrece mifik. Entra a "Cómo usar mifik" (desde la barra lateral o desde Ayuda y sugerencias), ve el índice de secciones agrupado como en la navegación de la app, abre cualquiera y pasa a la siguiente.

**Why this priority**: da la visión de conjunto que el "?" (que es puntual) no da; es el lugar al que se puede enviar a alguien.

**Independent Test**: abrir "Cómo usar mifik", recorrer las 13 páginas desde el índice y con "siguiente/anterior", y comprobar que cada una tiene sus cinco partes y sus capturas.

**Acceptance Scenarios**:

1. **Given** una persona con sesión, **When** abre "Cómo usar mifik", **Then** ve el índice con las 13 secciones agrupadas igual que la navegación de la app.
2. **Given** una página abierta, **When** toca "Ir a la sección", **Then** llega a esa sección de la app.
3. **Given** una página abierta, **When** toca "siguiente", **Then** pasa a la página que sigue en el orden del índice.

---

### User Story 3 - Leer la guía antes de crear una cuenta (Priority: P2)

Alguien que todavía no usa mifik busca cómo funciona (o llega desde un buscador con una pregunta como "cómo registrar una compra en cuotas"). En el sitio público entra a Ayuda, ve el índice y lee la página de la sección, con las mismas capturas y el mismo texto que verá dentro de la app. Al final, una invitación a crear su cuenta.

**Why this priority**: sirve para decidir si la app le sirve y atrae visitas desde buscadores; no bloquea a quien ya usa la app.

**Independent Test**: abrir `/es/ayuda/` y `/en/help/` sin sesión, recorrer las páginas, comprobar que el texto coincide con el de la app y que cada página tiene título, descripción, dirección canónica y su par en el otro idioma.

**Acceptance Scenarios**:

1. **Given** un visitante sin sesión, **When** abre `/es/ayuda/`, **Then** ve el índice y puede abrir cualquiera de las 13 páginas.
2. **Given** una página de Ayuda, **When** el visitante cambia de idioma, **Then** llega a la misma página en el otro idioma.
3. **Given** cualquier página del sitio, **When** el visitante mira el footer, **Then** hay un enlace a Ayuda, distinto del de Guías.
4. **Given** una página de Ayuda, **When** termina de leer, **Then** encuentra la acción para crear cuenta (o "Ir a la app" si ya tiene sesión).

---

### User Story 4 - La guía de primeros pasos lleva a la explicación (Priority: P3)

Una persona recién registrada ve la guía de primeros pasos en el Panel. Junto al paso pendiente hay un enlace "Cómo funciona" que abre la página de la guía de ese paso (Cuentas, Movimientos o el Panel para la cartera).

**Why this priority**: conecta lo que ya existe con lo nuevo; útil, pero la guía se puede usar sin esto.

**Independent Test**: con una cuenta nueva, ver cada uno de los tres pasos como pendiente y comprobar que su enlace abre la página correcta.

**Acceptance Scenarios**:

1. **Given** el paso "crear una cuenta" pendiente, **When** toca "Cómo funciona", **Then** se abre la guía de Cuentas.
2. **Given** los tres pasos hechos, **When** la guía de primeros pasos desaparece, **Then** el acceso a la guía sigue disponible por "?" y por "Cómo usar mifik".

---

### User Story 5 - El contenido no se publica incompleto (Priority: P3)

El equipo agrega o cambia una sección de la app. Antes de publicar, una verificación falla si alguna sección de la app no tiene página, si una página no tiene su traducción, si una captura referida no existe o no tiene texto alternativo, o si una sección tiene botón "?" que apunta a una página inexistente.

**Why this priority**: protege la promesa "lo que se lee en un lado es lo mismo que en el otro" en el tiempo; no aporta valor visible el primer día.

**Independent Test**: borrar la versión en inglés de una página (o una captura) y comprobar que la verificación falla nombrando qué falta; restaurarla y comprobar que pasa.

**Acceptance Scenarios**:

1. **Given** una página sin su versión en inglés, **When** corre la verificación, **Then** falla nombrando la página y el idioma faltante.
2. **Given** una captura citada sin texto alternativo, **When** corre la verificación, **Then** falla nombrando la página y la captura.
3. **Given** todo completo, **When** corre la verificación, **Then** pasa.

---

### Edge Cases

- La persona abre "?" con cambios en curso en la propia pantalla (filtros, scroll, un campo en línea sin enviar): la guía se abre encima sin tocarlos y al cerrarla todo sigue igual. Mientras un panel o ventana modal está abierto, el "?" del encabezado queda tapado y no se puede usar; la guía de esa sección se abre al cerrar el modal.
- Teléfono: no hay espacio a un costado; la guía se abre a pantalla completa y al cerrarla se vuelve a la sección en el mismo estado.
- Una captura no carga (red lenta o caída): se muestra su texto alternativo y el texto de la página sigue legible.
- La app cambia y una captura queda desactualizada: no lo detecta la verificación automática; se cubre con la revisión (ver Assumptions).
- Una sección de la navegación que no está en la lista (hoy Novedades y la propia "Cómo usar mifik"): no lleva página; cualquier sección nueva de la navegación debe agregarse a la guía o quedar declarada como excluida, o la verificación falla.
- Un enlace dentro de una página apunta a otra sección: en la app lleva a la guía de esa sección (o a la sección); en el sitio, a su página de Ayuda.
- Visitante del sitio con sesión abierta: la llamada final dice "Ir a la app" en vez de "Crear cuenta", igual que el resto del sitio.

## Requirements _(mandatory)_

### Functional Requirements

**Contenido**

- **FR-001**: La guía MUST tener exactamente una página por cada una de estas 13 secciones: Panel, Cuentas, Movimientos, Importar, Cuotas, Deudas, Gastos fijos, Ahorros, Tipos de cambio, Columnas propias, Plantillas, Perfil y Ayuda y sugerencias.
- **FR-002**: Cada página MUST contener, en este orden: para qué sirve; qué se ve en la sección; cómo hacer sus tareas principales, paso a paso; qué conviene saber (reglas que sorprenden); y con qué secciones se relaciona, con enlace a cada una.
- **FR-003**: Cada página MUST existir en español y en inglés, con el mismo contenido.
- **FR-004**: Cada página MUST incluir capturas reales de la app que ilustren sus pasos principales, con texto alternativo descriptivo en el idioma de la página.
- **FR-004a**: Cada captura MUST existir en cuatro variantes: escritorio-claro, escritorio-oscuro, teléfono-claro y teléfono-oscuro. Se MUST mostrar la variante que coincide con el tema activo de quien lee (en la app, su preferencia; en el sitio, el tema elegido o el del sistema) y con su ancho de pantalla (teléfono por debajo del ancho de teléfono de la app, escritorio por encima). Al cambiar el tema o el ancho, la captura MUST cambiar sin recargar.
- **FR-004b**: Las capturas MUST generarse con un comando reproducible que levanta la app localmente con la base de demostración, entra con el usuario de demostración y produce las cuatro variantes de cada captura declarada; correrlo dos veces sobre la misma versión de la app y los mismos datos produce el mismo resultado. Nunca se conecta a producción.
- **FR-005**: Las capturas MUST tomarse con datos de demostración; ninguna puede mostrar datos de una persona real (nombre, RUT, correo, números de cuenta, montos o movimientos reales).
- **FR-006**: El texto MUST describir solo lo que la app hace hoy; no menciona funciones que no existen ni promete funciones futuras.
- **FR-007**: El texto y las capturas MUST ser una sola fuente: el sitio y la app muestran exactamente el mismo contenido para la misma página e idioma.
- **FR-008**: Cada página MUST tener un título y una descripción corta propios (para el índice, la pestaña del navegador y los buscadores).

**Sitio público**

- **FR-009**: El sitio MUST tener una sección Ayuda en `/es/ayuda/` y `/en/help/`, con un índice y una página por sección, separada de las guías financieras.
- **FR-010**: Cada página de Ayuda MUST ser visible para buscadores, con su dirección canónica, su par en el otro idioma y su entrada en el mapa del sitio.
- **FR-011**: El footer de todas las páginas del sitio MUST enlazar a Ayuda.
- **FR-012**: Cada página de Ayuda MUST terminar con la acción para crear cuenta (o "Ir a la app" cuando hay sesión).
- **FR-013**: El cambio de idioma en una página de Ayuda MUST llevar a la misma página en el otro idioma.

**App**

- **FR-014**: La app MUST tener una pantalla "Cómo usar mifik" con el índice (agrupado como la navegación de la app) y una página por sección, con "Ir a la sección" y "anterior/siguiente".
- **FR-015**: "Cómo usar mifik" MUST tener su ítem al pie de la navegación de la app, justo encima de "Ayuda y sugerencias", en las tres formas de la navegación (barra lateral abierta, barra angosta de íconos y hoja "Más" del teléfono), y MUST poder abrirse también desde la pantalla Ayuda y sugerencias.
- **FR-016**: El encabezado de cada una de las 13 secciones MUST tener un botón "?" con nombre accesible ("Cómo funciona <sección>") que abre la página de esa sección a un costado, sin salir de la sección.
- **FR-016a**: Las pantallas secundarias de una sección (por ejemplo, el detalle de una cuenta y cada una de sus pestañas, cada subsección de Perfil, el detalle de una columna propia) MUST tener también su "?", que abre la página de su sección posicionada en el apartado que explica esa pantalla. Cada pantalla secundaria tiene declarado a qué apartado corresponde; la verificación de FR-021 falla si ese apartado no existe en algún idioma.
- **FR-016b**: Mientras una persona no haya abierto la guía de una sección, el "?" de esa sección MUST mostrar una marca suave (sin abrir nada solo); la marca desaparece al abrir esa guía por cualquier camino ("?", "Cómo usar mifik" o primeros pasos). Qué guías ya abrió MUST guardarse en su cuenta, así que la marca no reaparece en otro dispositivo; si guardarlo falla, la guía igual se abre y la marca puede reaparecer después.
- **FR-017**: Abrir y cerrar la guía desde "?" MUST dejar la sección en el mismo estado en que estaba.
- **FR-018**: La guía MUST mostrarse en el idioma de la persona en la app.
- **FR-019**: Cada paso pendiente de la guía de primeros pasos MUST ofrecer un enlace a la página de la guía correspondiente (cuenta → Cuentas; movimiento → Movimientos; cartera → Panel).
- **FR-020**: La guía MUST funcionar sin conexión con el servidor de datos de la persona (no depende de que carguen sus cuentas o movimientos).

**Verificación**

- **FR-021**: Una verificación previa a publicar MUST fallar, nombrando qué falta, si: una de las 13 secciones no tiene página; una página no tiene su versión en algún idioma; una página no tiene sus partes requeridas; una captura citada no existe, le falta alguna de sus cuatro variantes o no tiene texto alternativo; o un "?" de la app apunta a una página inexistente.

### Key Entities

- **Página de la guía**: una por sección de la app y por idioma. Tiene sección a la que corresponde, título, descripción corta, cuerpo (las cinco partes), capturas citadas y orden en el índice.
- **Captura**: imagen real de la app tomada con datos de demostración; pertenece a una página, lleva texto alternativo por idioma y tiene cuatro variantes (escritorio/teléfono × claro/oscuro).
- **Sección de la app**: cada pantalla listada en FR-001; tiene nombre, grupo de navegación y una página asociada.
- **Guía vista**: por persona, qué secciones de la guía ya abrió (sin fecha de lectura ni tiempo de lectura); se borra con la cuenta.
- **Apartado**: una parte con nombre dentro de una página (por ejemplo, "Facturación de la tarjeta de crédito" en Cuentas), con un identificador estable igual en ambos idiomas, al que puede apuntar el "?" de una pantalla secundaria o un enlace desde otra página.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: Las 13 secciones tienen página en español e inglés, visibles tanto en el sitio como en la app (26 páginas por superficie).
- **SC-002**: Desde cualquier sección de la app, la guía de esa sección se abre en un toque y se cierra volviendo exactamente al mismo estado.
- **SC-003**: Para cada página, el texto que se ve en el sitio y en la app es idéntico (comparación automática).
- **SC-004**: Ninguna captura publicada contiene datos de una persona real (revisión manual de todas las capturas antes de publicar).
- **SC-005**: Quitar una página, una traducción o el texto alternativo de una captura hace fallar la verificación el 100% de las veces.
- **SC-006**: Una persona nueva que lee la página de una sección puede completar su tarea principal (por ejemplo, registrar un movimiento o crear un plan de cuotas) en el primer intento.
- **SC-007**: Las páginas de Ayuda del sitio mantienen el rendimiento y accesibilidad actuales del sitio (mismo puntaje que las guías financieras en una medición móvil).

## Assumptions

- Las capturas se toman con el usuario de demostración que ya trae la app (datos ficticios); si hace falta, se agregan datos ficticios para que una captura muestre lo que la página explica.
- Las capturas de teléfono se toman con la forma de teléfono de la app (barra inferior, ventanas a pantalla completa), así que pueden encuadrar algo distinto que las de escritorio; el texto alternativo describe lo mismo en ambas.
- Una captura desactualizada por un cambio de diseño no se detecta automáticamente: se vuelven a generar con el comando cuando cambia la sección correspondiente y en la revisión anual del contenido.
- Las fechas y montos que aparecen en las capturas salen de los datos de demostración y pueden quedar fijos en el tiempo; no se actualizan solos.
- El contenido lo redacta el equipo a partir del comportamiento real de la app, y el dueño del producto lo revisa antes de publicarlo.
- Novedades no lleva página (ya es en sí un texto para personas) ni la propia pantalla "Cómo usar mifik".
- La guía de primeros pasos conserva sus tres pasos; solo gana los enlaces.
- No se agrega búsqueda, tour guiado, videos ni guía para funciones futuras.
- "Ayuda y sugerencias" (`/support`) sigue existiendo; la guía es contenido de lectura, no un canal de contacto.
