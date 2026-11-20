# Feature Specification: Formulario de soporte y sugerencias en la app

**Feature Branch**: `042-support-messages` (trabajado sobre `dev`)

**Created**: 2026-11-19

**Status**: Draft

**Input**: User description: "Formulario de soporte y sugerencias en la app. Quienes usan mifik hoy no tienen cómo escribirnos desde la app. Queremos un formulario para pedir ayuda, dar un consejo o una idea, pedir un cambio o mejora, reportar un error u otra cosa, y que la persona pueda seguir lo que envió. Dónde se abre: desde un ítem 'Ayuda y sugerencias' en la barra lateral (en el teléfono, dentro de 'Más'), desde Perfil, y desde la pantalla de error de la app y los mensajes de error del servidor; desde un error, el tipo 'Reporte de error' ya viene elegido. Qué se envía: tipo (Soporte, Consejo o idea, Pedido de cambio o mejora, Reporte de error, Otro), asunto y mensaje. Se agregan solos unos datos técnicos (sección de la app, versión v1.N y navegador), que se muestran antes de enviar y se pueden quitar; nunca incluyen montos, saldos ni datos financieros. El espacio para adjuntar una captura aparece como 'Próximamente' (es otra tarea). Qué pasa al enviar: el mensaje queda guardado y el equipo recibe un aviso en contacto@mifik.cl, con la respuesta dirigida al correo confirmado de la persona; si el aviso falla, el mensaje no se pierde. La persona ve la confirmación en la app; no recibe correo de acuse. Un doble clic o un reintento no duplica el mensaje. Seguimiento: 'Mis mensajes' lista lo enviado con su estado: Recibido, En revisión o Respondido; por ahora el equipo cambia el estado fuera de la app. Límite: hasta 5 mensajes por persona en 24 horas; al pasarse, se explica cuándo puede volver a escribir. Retención en dos clases: Producto (Reporte de error, Pedido de cambio o mejora, Consejo o idea) se conserva siempre; al eliminar la cuenta pierde todo vínculo con la persona y quedan solo el tipo, el asunto, el texto, el estado y los datos técnicos; al enviar uno se avisa que el texto se conserva sin su nombre y que no incluya datos personales. Ayuda (Soporte, Otro) se borra al eliminar la cuenta y, además, sola, 6 meses después de quedar Respondida. Privacidad: la política de privacidad explica qué se guarda, para qué y cuánto tiempo, y 'Descargar mis datos' incluye los mensajes de la persona. Idiomas: todo en español e inglés. Fuera de alcance: la captura de pantalla, un panel de administración para responder o cambiar estados, respuestas dentro de la app y notificaciones. Listo cuando: una persona envía cada tipo desde las tres entradas, lo ve en 'Mis mensajes' con su estado, el equipo recibe el aviso con los datos técnicos y sin datos financieros, el sexto envío del día se rechaza con una explicación, y eliminar la cuenta borra los de Ayuda y deja anónimos los de Producto."

## Contexto

Hoy la única forma de contactar al equipo de _mifik_ es escribir a contacto@mifik.cl desde el correo
propio, sin saber qué datos ayudan y sin forma de seguir lo enviado. Los errores que ve una persona
dentro de la app se pierden si no se toma la molestia de escribir aparte. Las ideas y pedidos de mejora
son valiosos para el producto y conviene conservarlos aunque la persona después cierre su cuenta, pero
sin quedarse con sus datos personales. Las consultas de ayuda, en cambio, no tienen valor una vez
resueltas.

## Clarifications

### Session 2026-11-19

- Q: ¿La persona puede borrar sus propios mensajes desde "Mis mensajes"? → A: Sí. "Eliminar" en un
  mensaje de Ayuda lo borra; en uno de Producto lo quita de "Mis mensajes" y lo deja anónimo, igual que
  al cerrar la cuenta.
- Q: Al abrirse desde un error, ¿qué datos técnicos del error se agregan? → A: La sección, el código de
  error y el tipo de fallo (conexión, servidor, pantalla de error de la app), sin ningún dato de la
  solicitud.
- Q: ¿En qué errores aparece "Reportar este error"? → A: En la pantalla de error de la app y en los
  bloques de error que reemplazan el contenido cuando una vista no carga (servidor, no encontrado); no
  en los avisos emergentes de una acción.

### Session 2026-11-20

- Q: La "sección" como ruta técnica (`/exchange-rates`) es poco intuitiva. → A: Se elige en un árbol
  de pantallas y sus partes, preseleccionado según la pantalla de origen (FR-004).

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Escribir al equipo desde la app (Priority: P1)

Una persona con sesión abre "Ayuda y sugerencias" desde la barra lateral (o "Más" en el teléfono), o
desde Perfil. Elige el tipo de mensaje, escribe un asunto y el mensaje, revisa los datos técnicos que
se van a incluir (sección, versión, navegador) y puede quitarlos. Envía y ve una confirmación de que el
mensaje llegó y de que la respuesta llegará a su correo. El equipo recibe un aviso en contacto@mifik.cl
con el tipo, el asunto, el mensaje y los datos técnicos, y al responderlo la respuesta va al correo de
la persona.

**Why this priority**: es el valor mínimo de la feature: poder escribirnos desde la app sin salir de
ella, con el contexto técnico que ayuda a resolver.

**Independent Test**: enviar un mensaje de cada tipo desde la barra lateral y desde Perfil; cada uno
aparece guardado y el equipo recibe el aviso con los datos técnicos y la dirección de respuesta de la
persona.

**Acceptance Scenarios**:

1. **Given** una persona con sesión, **When** abre "Ayuda y sugerencias" desde la barra lateral,
   **Then** ve el formulario con los cinco tipos, el asunto, el mensaje, los datos técnicos que se
   incluirán y el espacio de captura marcado "Próximamente".
2. **Given** el formulario completo, **When** envía, **Then** ve una confirmación que dice que el
   equipo responderá a su correo, y el mensaje queda guardado.
3. **Given** un mensaje enviado, **When** el equipo revisa contacto@mifik.cl, **Then** encuentra un
   aviso con tipo, asunto, mensaje y los datos técnicos incluidos, y responderlo se dirige al correo
   confirmado de la persona.
4. **Given** que la persona quitó los datos técnicos antes de enviar, **When** el equipo recibe el
   aviso, **Then** el aviso no contiene datos técnicos.
5. **Given** cualquier envío, **When** se inspecciona lo guardado y el aviso, **Then** no contiene
   montos, saldos, números de cuenta ni ningún otro dato financiero.
6. **Given** que la persona presiona "Enviar" dos veces o el navegador reintenta el envío, **When** se
   procesan, **Then** existe un solo mensaje.

---

### User Story 2 - Seguir lo que envié (Priority: P2)

La persona abre "Mis mensajes" (dentro de la misma sección) y ve lo que envió, el más reciente primero,
con su tipo, asunto, fecha y estado: Recibido, En revisión o Respondido. Al abrir uno ve el texto
completo y los datos técnicos que se incluyeron.

**Why this priority**: da confianza en que lo enviado llegó y en qué va; depende de US1.

**Independent Test**: enviar dos mensajes, cambiar el estado de uno fuera de la app y ver ambos en
"Mis mensajes" con su estado correcto.

**Acceptance Scenarios**:

1. **Given** una persona que envió mensajes, **When** abre "Mis mensajes", **Then** ve cada uno con
   tipo, asunto, fecha de envío y estado, el más reciente primero.
2. **Given** un mensaje que el equipo marcó "Respondido" fuera de la app, **When** la persona vuelve a
   "Mis mensajes", **Then** ve el estado "Respondido".
3. **Given** una persona sin mensajes, **When** abre "Mis mensajes", **Then** ve un estado vacío que la
   invita a escribir.
4. **Given** dos personas, **When** cada una abre "Mis mensajes", **Then** cada una ve solo los suyos.
5. **Given** un mensaje de Ayuda en "Mis mensajes", **When** la persona lo elimina y confirma, **Then**
   el mensaje se borra.
6. **Given** un mensaje de Producto en "Mis mensajes", **When** la persona lo elimina y confirma,
   **Then** desaparece de su lista y queda guardado sin vínculo con ella; la confirmación lo explica
   antes de actuar.

---

### User Story 3 - Reportar un error desde donde ocurre (Priority: P2)

Cuando la app muestra su pantalla de error, o una vista no carga y muestra un bloque de error del
servidor, la persona ve un enlace "Reportar este error". Al usarlo, el formulario se abre con el tipo "Reporte de error" ya elegido y los
datos técnicos de dónde ocurrió.

**Why this priority**: captura los errores justo cuando pasan, que es cuando la persona tiene el
contexto; depende de US1.

**Independent Test**: provocar la pantalla de error y una vista que no carga por un error del
servidor; desde cada uno, "Reportar este error" abre el formulario con el tipo correcto, la sección
y el código del error; un aviso emergente de error de una acción no lo ofrece.

**Acceptance Scenarios**:

1. **Given** la pantalla de error de la app, **When** la persona elige "Reportar este error", **Then**
   se abre el formulario con "Reporte de error" elegido y, en los datos técnicos, la sección donde
   ocurrió, el código de error (si lo hay) y el tipo de fallo (conexión, servidor o pantalla de error
   de la app), sin ningún dato de la solicitud.
2. **Given** una vista que no cargó y muestra un bloque de error del servidor o de "no encontrado",
   **When** la persona elige "Reportar este error", **Then** pasa lo mismo, sin perder lo que estaba
   viendo al cerrar el formulario.
3. **Given** un aviso emergente de error de una acción (por ejemplo, una regla que rechaza un
   movimiento) o un bloque de error de conexión, **When** se muestra, **Then** no ofrece "Reportar este
   error".
4. **Given** el formulario abierto desde un error, **When** la persona cambia el tipo, **Then** puede
   elegir cualquier otro.

---

### User Story 4 - Límite de envíos (Priority: P3)

Una persona puede enviar hasta 5 mensajes en 24 horas. Al intentar el sexto, el envío se rechaza y se
le explica cuándo podrá volver a escribir. Lo que escribió no se pierde del formulario.

**Why this priority**: protege el buzón del equipo de abusos y errores repetidos; no cambia el flujo
normal.

**Independent Test**: enviar 5 mensajes y luego un sexto; el sexto se rechaza con la hora a partir de
la cual puede volver a intentarlo.

**Acceptance Scenarios**:

1. **Given** una persona que envió 5 mensajes en las últimas 24 horas, **When** intenta un sexto,
   **Then** se rechaza, se le dice cuándo podrá volver a escribir, y su texto sigue en el formulario.
2. **Given** que pasaron 24 horas desde el más antiguo de esos 5, **When** intenta de nuevo, **Then**
   el envío se acepta.
3. **Given** un reintento del mismo envío (US1, escenario 6), **When** se procesa, **Then** no cuenta
   como un mensaje adicional para el límite.

---

### User Story 5 - Qué pasa con mis mensajes (Priority: P2)

Los mensajes de tipo **Producto** (Reporte de error, Pedido de cambio o mejora, Consejo o idea) se
conservan siempre para mejorar el producto. Al elegir uno de esos tipos, el formulario avisa que el
texto se conserva sin su nombre aunque elimine la cuenta, y que no incluya datos personales. Los de
tipo **Ayuda** (Soporte, Otro) se borran al eliminar la cuenta y, además, solos, 6 meses después de
quedar Respondidos. Al eliminar la cuenta, los de Producto pierden todo vínculo con la persona. La
política de privacidad lo explica y "Descargar mis datos" incluye los mensajes de la persona.

**Why this priority**: es una obligación de privacidad (Ley 21.719) y una decisión de producto sobre
qué conservar; sin ella la feature no puede salir.

**Independent Test**: con una cuenta que tiene mensajes de ambas clases, eliminar la cuenta; los de
Ayuda desaparecen y los de Producto quedan sin ningún dato que identifique a la persona.

**Acceptance Scenarios**:

1. **Given** el formulario, **When** la persona elige un tipo de Producto, **Then** ve el aviso de que
   el texto se conserva sin su nombre y que no incluya datos personales; con un tipo de Ayuda no ve ese
   aviso.
2. **Given** una cuenta con mensajes de Ayuda y de Producto, **When** la persona elimina su cuenta,
   **Then** los de Ayuda se borran y los de Producto quedan con tipo, asunto, texto, estado, fechas y
   datos técnicos, sin vínculo con la persona ni su correo.
3. **Given** un mensaje de Ayuda que quedó Respondido hace más de 6 meses, **When** pasa el borrado
   periódico, **Then** el mensaje se borra; uno Respondido hace menos, o no Respondido, se mantiene.
4. **Given** una persona con mensajes, **When** usa "Descargar mis datos", **Then** el archivo incluye
   sus mensajes con tipo, asunto, texto, estado, fechas y datos técnicos.
5. **Given** la política de privacidad publicada, **When** se lee, **Then** explica qué se guarda de un
   mensaje, para qué, a quién llega el aviso y cuánto tiempo se conserva cada clase.

---

### Edge Cases

- **La persona no tiene su correo confirmado**: puede enviar igual; el aviso al equipo lo indica y no
  propone una dirección de respuesta, y la confirmación en la app le dice que confirme su correo para
  recibir la respuesta.
- **El aviso al equipo no se puede enviar** (servicio de correo caído o apagado fuera de producción):
  el mensaje queda guardado igual y la persona ve la confirmación normal; el fallo queda registrado para
  el equipo.
- **Mensaje vacío o demasiado largo**: el asunto y el mensaje son obligatorios; hay un largo máximo y el
  formulario dice cuánto queda antes de llegar a él.
- **La persona pega datos financieros en el texto**: el texto es suyo y se guarda tal cual; el
  formulario recuerda no incluir números de cuenta ni de tarjeta. La regla "nunca datos financieros"
  aplica a lo que la app agrega sola.
- **Sesión expirada al enviar**: el envío se rechaza como cualquier acción sin sesión y el texto no se
  pierde del formulario mientras la página siga abierta.
- **Un mensaje de Producto cuyo estado cambia después de eliminada la cuenta**: sigue siendo un mensaje
  válido para el equipo; simplemente no tiene a quién avisar.
- **"Reportar este error" sin sesión** (la pantalla de error puede aparecer fuera de la app con
  sesión): solo se ofrece cuando hay sesión; sin sesión no aparece.
- **Cambio de idioma**: los tipos y estados se muestran en el idioma de la persona; el aviso al equipo
  usa siempre el mismo idioma.

## Requirements _(mandatory)_

### Functional Requirements

- **FR-001**: Una persona con sesión MUST poder abrir "Ayuda y sugerencias" desde la barra lateral
  (dentro de "Más" en el teléfono) y desde Perfil.
- **FR-002**: La pantalla de error de la app y los bloques de error que reemplazan el contenido de una
  vista que no cargó (fallo del servidor o "no encontrado") MUST ofrecer "Reportar este error" cuando
  hay sesión, abriendo el formulario con el tipo "Reporte de error" ya elegido. Los avisos emergentes de
  error de una acción y los bloques de error de conexión MUST NOT ofrecerlo.
- **FR-003**: El formulario MUST pedir tipo (Soporte, Consejo o idea, Pedido de cambio o mejora,
  Reporte de error, Otro), asunto y mensaje; asunto y mensaje son obligatorios y tienen un largo máximo
  visible.
- **FR-004**: El formulario MUST mostrar los datos técnicos que se incluirán —**dónde ocurrió**, la
  versión publicada (v1.N) y navegador/sistema— y permitir no incluirlos. "Dónde ocurrió" se elige en
  un **árbol de la app** (cada pantalla y las partes de ella donde algo puede fallar, por ejemplo
  Cuentas › Detalle de una cuenta › Facturación › Pagar o prepagar), preseleccionado en la pantalla de
  la que la persona llegó; se puede elegir una pantalla o una de sus partes, y "Otra parte / no sé".
- **FR-004a**: Cuando el formulario se abre desde un error, los datos técnicos MUST agregar el código de
  error (si lo hay) y el tipo de fallo (conexión, servidor o pantalla de error de la app), y nada de la
  solicitud que falló (cuerpo, parámetros ni respuesta).
- **FR-005**: Los datos técnicos MUST NOT incluir montos, saldos, números de cuenta o tarjeta,
  movimientos ni ningún otro dato financiero, ni direcciones o parámetros que los contengan.
- **FR-006**: El formulario MUST mostrar un espacio para adjuntar una captura marcado "Próximamente",
  sin función.
- **FR-007**: Al enviar, el mensaje MUST quedar guardado antes de cualquier aviso, y la persona MUST ver
  una confirmación en la app; no se envía correo de acuse a la persona.
- **FR-008**: Cada mensaje guardado MUST generar un aviso al equipo en contacto@mifik.cl con tipo,
  asunto, mensaje, fecha, datos técnicos incluidos y, si la persona tiene correo confirmado, ese correo
  como dirección de respuesta. Un fallo del aviso MUST NOT perder ni rechazar el mensaje y MUST quedar
  registrado.
- **FR-009**: Repetir el mismo envío (doble clic, reintento) MUST NOT crear un segundo mensaje ni contar
  dos veces para el límite.
- **FR-010**: Una persona MUST NOT poder enviar más de 5 mensajes en 24 horas; el sexto se rechaza con
  la hora a partir de la cual puede volver a escribir.
- **FR-011**: "Mis mensajes" MUST listar solo los mensajes de la persona, del más reciente al más
  antiguo, con tipo, asunto, fecha y estado, y permitir ver el texto y los datos técnicos de cada uno.
- **FR-012**: Cada mensaje MUST tener un estado: Recibido (al crearse), En revisión o Respondido. Esta
  feature no ofrece forma de cambiarlo en la app; el equipo lo cambia por fuera y la app muestra el
  estado vigente.
- **FR-013**: Los tipos Reporte de error, Pedido de cambio o mejora y Consejo o idea MUST pertenecer a
  la clase **Producto**; Soporte y Otro a la clase **Ayuda**.
- **FR-014**: Al elegir un tipo de Producto, el formulario MUST avisar que el texto se conserva sin su
  nombre aunque elimine la cuenta y que no incluya datos personales.
- **FR-015**: Al eliminar la cuenta, los mensajes de Ayuda MUST borrarse y los de Producto MUST perder
  todo vínculo con la persona (incluido su correo), conservando tipo, asunto, texto, estado, fechas y
  datos técnicos.
- **FR-016**: Un mensaje de Ayuda MUST borrarse solo 6 meses después de quedar Respondido.
- **FR-017**: "Descargar mis datos" MUST incluir los mensajes de la persona.
- **FR-018**: La política de privacidad MUST explicar qué se guarda de un mensaje, para qué, a quién
  llega el aviso y cuánto tiempo se conserva cada clase.
- **FR-019**: Todos los textos de la feature MUST existir en español e inglés.
- **FR-020**: La persona MUST poder eliminar un mensaje propio desde "Mis mensajes", con confirmación:
  uno de Ayuda se borra; uno de Producto pierde todo vínculo con ella (mismo resultado que el FR-015) y
  deja de aparecer en su lista. Eliminar no devuelve cupo al límite del FR-010.

### Key Entities

- **Mensaje de soporte**: lo que una persona envía al equipo. Tiene tipo, clase (Producto o Ayuda,
  derivada del tipo), asunto, texto, estado (Recibido, En revisión, Respondido), fecha de envío, fecha
  en que quedó Respondido, datos técnicos opcionales y la persona que lo envió (que se pierde al
  eliminar la cuenta si es de Producto).
- **Datos técnicos**: sección de la app, versión publicada y navegador/sistema en el momento del envío;
  si viene de un error, además su código y tipo de fallo. Sin datos financieros.
- **Aviso al equipo**: el correo que recibe contacto@mifik.cl por cada mensaje; no se guarda aparte del
  mensaje.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: Una persona envía un mensaje desde cualquiera de las tres entradas en menos de 1 minuto,
  sin salir de la app.
- **SC-002**: El 100% de los mensajes enviados queda guardado aunque el aviso al equipo falle.
- **SC-003**: Ningún aviso ni mensaje guardado contiene datos financieros agregados por la app (verificado
  en todos los tipos y entradas).
- **SC-004**: Un mensaje enviado aparece en "Mis mensajes" de inmediato, y un cambio de estado hecho
  por el equipo se ve la próxima vez que la persona abre la lista.
- **SC-005**: Repetir un envío 10 veces seguidas produce exactamente 1 mensaje.
- **SC-006**: El sexto envío en 24 horas se rechaza en el 100% de los casos y dice cuándo volver a
  intentar.
- **SC-007**: Tras eliminar una cuenta, 0 mensajes de Ayuda de esa persona quedan guardados y 0
  mensajes de Producto conservan algo que la identifique.

## Assumptions

- Solo personas con sesión pueden escribir; el sitio público sigue usando contacto@mifik.cl.
- La versión v1.N es la publicada que la app ya conoce (Novedades); en local puede mostrarse como la
  próxima versión pendiente.
- El aviso al equipo usa el mismo servicio de correo que los correos de cuenta; fuera de producción no
  se envía, y eso no impide guardar el mensaje.
- El equipo responde desde su propio correo; responder dentro de la app queda fuera de alcance.
- El estado lo cambia el equipo directamente en la base de datos hasta que exista un panel de
  administración (fuera de alcance).
- Los largos máximos razonables: asunto ~120 caracteres, mensaje ~4.000 caracteres.
- El texto escrito por la persona no se revisa ni se filtra; la responsabilidad de no incluir datos
  personales en un mensaje de Producto se comunica con el aviso del FR-014.
- El aviso al equipo queda como copia en el buzón contacto@mifik.cl, fuera de la app, con el nombre y
  el correo de la persona: eliminar el mensaje o la cuenta no lo borra de ahí. La política de
  privacidad lo declara con su retención (el equipo lo borra al responder o a más tardar a los 12
  meses).
- Conservar un mensaje de Producto sin vínculo con la persona se apoya en el interés legítimo de
  mejorar el producto; a diferencia del historial anonimizado retirado el 2026-10-14, no queda ningún
  identificador que lo una a ella. El texto libre puede contener datos que la persona escribió; por
  eso el aviso del FR-014.
- La captura de pantalla es una tarea aparte (ClickUp "Soporte: adjuntar captura de pantalla").
