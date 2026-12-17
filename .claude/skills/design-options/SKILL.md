---
name: design-options
description: >
  Crea un artifact con 5 propuestas de diseño distintas para una pantalla o componente,
  cada una en los 3 formatos (desktop, tablet y mobile), aplicando principios de usabilidad
  y las skills de diseño del repo. Úsala cuando el usuario pida "5 diseños", "opciones de
  diseño", "propuestas de UI", "explorar diseños", "canvas de diseños", "rediseñar X con
  varias alternativas" o quiera comparar enfoques visuales antes de implementar.
metadata:
  type: workflow
  author: simon
user-invocable: true
disable-model-invocation: false
---

# design-options — 5 diseños × 3 formatos en un artifact

Entrega UN artifact (HTML autocontenido, privado) donde el usuario compara **5 enfoques
realmente distintos** de una misma pantalla, cada uno mostrado en **desktop, tablet y mobile**.
Responde siempre en español.

## 1. Entender el encargo (antes de diseñar)

1. Identifica la pantalla/componente y su **tarea principal** (qué debe lograr la persona en
   10 segundos). Si falta, pregunta UNA vez; si hay un default razonable, úsalo y dilo.
2. Lee el contexto real, no inventes:
   - `CLAUDE.md` (breakpoints, tokens, convenciones, reglas de dominio de la sección).
   - El componente/ruta actual en `apps/web/src/domains/<dominio>/` si es un rediseño.
   - `packages/ui/src/styles/fik.css` y `apps/web/src/styles/index.css` para tokens.
   - `docs/MVP.md` si toca alcance (Chile, CLP/USD/CLF).
3. Usa **datos de ejemplo realistas** del dominio (montos CLP con `$14.404`, nombres reales de
   categorías, fechas es-CL). Incluye el caso difícil: nombre largo, lista vacía, valor grande.

## 2. Skills de diseño a aplicar (invócalas con Skill, no de memoria)

| Cuándo                                               | Skill                        |
| ---------------------------------------------------- | ---------------------------- |
| Siempre, base visual anti-genérica                   | `design-taste-frontend`      |
| Pulido, jerarquía, detalles invisibles               | `emil-design-eng`            |
| Mobile se siente nativo (safe areas, táctil, sheets) | `mobile-native`              |
| Hay una pantalla existente que mejorar               | `redesign-existing-projects` |
| Movimiento/transiciones en las propuestas            | `animate`                    |
| Verificar datos extremos al final                    | `break-ui`                   |
| Una de las 5 propuestas con lenguaje Apple           | `apple-design`               |

Carga `design-taste-frontend`, `mobile-native` y `emil-design-eng` como mínimo antes de dibujar.

## 3. Cinco propuestas distintas (no variaciones de color)

Cada una cambia **estructura y jerarquía**, no solo estilo. Elige 5 ejes distintos, por ejemplo:

1. **Densa / tabla** — máxima información, escaneo rápido, power user.
2. **Tarjetas** — una tarjeta por elemento, acciones visibles.
3. **Resumen primero** — KPI/gráfico arriba, detalle debajo (lo urgente primero).
4. **Lista + panel de detalle** (master–detail) — dos paneles en ancho, pantallas en mobile.
5. **Guiada / mínima** — una acción dominante, divulgación progresiva.

Ajusta los ejes a la pantalla. Cada propuesta lleva **nombre corto + una frase de hipótesis**
("Prioriza X porque la tarea principal es Y") y un **trade-off** honesto (qué sacrifica).

## 4. Los 3 formatos (coinciden con el repo)

Marcos de dispositivo fijos y reales, no solo "más angosto":

| Formato | Ancho del marco | Notas                                                                                     |
| ------- | --------------- | ----------------------------------------------------------------------------------------- |
| Mobile  | **390 × 844**   | barra de pestañas inferior (Panel, Cuentas, "+", Movimientos, Más), safe areas, sin hover |
| Tablet  | **820 × 1180**  | riel de iconos de 72px a la izquierda; una o dos columnas según contenido                 |
| Desktop | **1440 × 900**  | sidebar abierta de 240px, hasta dos columnas                                              |

Reglas por formato:

- Mobile: objetivos táctiles **≥ 44px**, inputs 16px (evita zoom iOS), acción primaria al alcance
  del pulgar, overlays como ventana completa / bottom sheet.
- Tablet: no es "desktop chico ni mobile grande"; decide explícitamente si hay panel lateral.
- Desktop: aprovecha el ancho sin estirar texto (líneas ≤ ~75 caracteres), tablas con cabecera clara.
- La estructura **cambia** entre formatos cuando mejora la tarea (tabla → lista, panel → pantalla).

## 5. Principios de usabilidad (checklist por propuesta)

Aplica y verifica en cada una de las 15 vistas:

- **Jerarquía**: una sola cosa protagonista; lo urgente primero. Máximo 1 acción primaria visible.
- **Visibilidad del estado**: carga, vacío, error, éxito. Muestra al menos el estado vacío y uno con datos.
- **Reconocer antes que recordar**: etiquetas visibles, iconos con texto cuando no son universales.
- **Ley de Fitts / pulgar**: acciones frecuentes grandes y cerca; destructivas lejos y con confirmación.
- **Ley de Hick**: pocas opciones por vista; el resto detrás de "Filtros", "Más" o divulgación progresiva.
- **Consistencia**: mismo patrón para la misma acción entre las 5 propuestas y con el sistema actual.
- **Prevención de errores**: validación en línea, valores por defecto sensatos, deshacer en vez de "¿seguro?".
- **Accesibilidad**: contraste ≥ 4.5:1 (texto) / 3:1 (UI), foco visible, no depender solo del color
  (estado = color + icono/texto), `aria-label` en botones de icono, `prefers-reduced-motion`.
- **Texto**: sin saltos de línea feos en chips/badges (`whitespace-nowrap`), nombres largos truncados
  con elipsis, números con `tabular-nums`, sin guiones largos en copy.
- **Datos sensibles**: respeta "ocultar saldos" (mostrar un estado enmascarado en al menos una vista).

## 6. Sistema visual del repo (no inventes uno nuevo)

- Tema **oscuro por defecto** + variante clara; usa SOLO tokens (CSS variables): `--background`,
  `--card`, `--border`, `--muted-foreground`, `--primary` (teal), `--accent` (clay), `--success`,
  `--destructive`, `--warning`, `--chip`, `--track`. **Nunca `#hex` sueltos** fuera de la definición de tokens.
  Copia los valores reales de los tokens desde `apps/web/src/styles/index.css` al `<style>` del artifact.
- Fuente **Geist** (fallback Inter/system-ui). Iconos estilo **Lucide** (SVG inline).
- Radios: tarjetas ~`9.6px`/`rounded-2xl`, chips `rounded-full`. Bordes sólidos, sombras mínimas.
- Dinero con `formatMoney` es-CL (`$95.000`), nunca flotantes en el copy.
- Marca en texto: _mifik_ en cursiva. Textos en español de Chile.

## 7. Estructura del artifact

Un único `index.html` autocontenido (CSS/JS inline, sin dependencias externas ni de red):

1. **Cabecera**: título, la tarea principal, supuestos de datos.
2. **Selector de tema** (oscuro/claro) que cambia `data-theme` en `<html>`.
3. **Navegación de propuestas**: pestañas `1 · Nombre` … `5 · Nombre`, más una vista
   **"Comparar"** con las 5 en miniatura (solo desktop) para decidir de un vistazo.
4. Por propuesta, **3 marcos en fila** (desktop, tablet, mobile) con escala `transform: scale()`
   para que quepan; scroll horizontal en pantallas chicas del propio visor. Cada marco con
   etiqueta de dispositivo y dimensiones.
5. Bajo cada propuesta: **hipótesis**, **fortalezas**, **trade-off** y **qué principios aplica**
   (3–4 viñetas, concretas).
6. Cierre: **recomendación** (cuál elegir y por qué, en 3 líneas) + preguntas abiertas.

Interactividad mínima útil: hover/foco, pestañas funcionales, un toggle de estado
(con datos / vacío / error) por propuesta si cabe. Sin librerías.

## 8. Flujo de trabajo

1. Contexto (§1) → cargar skills (§2) → decidir los 5 ejes (§3) y confirmarlos en una línea.
2. Llama a `mcp__claude-artifacts__guide` con `intent: "design"` y luego `topic: "pages"` y
   `topic: "design"` **antes de escribir el HTML** (reglas del servidor).
3. Escribe el HTML en el directorio scratchpad de la sesión y valida: sin errores de consola,
   15 marcos visibles, tema claro y oscuro legibles, sin desbordes a 390px.
4. Pasa `break-ui` mentalmente: nombre largo, 0 elementos, importe de 9 dígitos.
5. Publica con `publish_files` (o `publish_version`); el artifact queda **privado**.
   Entrega el enlace + resumen de una línea por propuesta + tu recomendación.
6. **No implementes nada en `apps/`** salvo que el usuario elija una propuesta. Al elegirla,
   implementa en el código real siguiendo `CLAUDE.md` (primitivas de `shared/ui`, tokens, i18n es/en).

## 9. Qué NO hacer

- No entregar 5 variaciones de color o espaciado del mismo layout.
- No usar un solo marco "responsive" que se redimensiona: son 3 marcos con estructura propia.
- No usar lorem ipsum, "Usuario 1" ni montos redondos irreales.
- No introducir fuentes, colores o iconografía ajenos al sistema del repo.
- No subir nada con datos reales de personas (usa los de demo).
