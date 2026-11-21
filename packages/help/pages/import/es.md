---
title: Importar
description: Trae la cartola de tu banco a una cuenta, o pasa toda tu planilla a mifik con la plantilla oficial.
---

## Para qué sirve {#purpose}

Importar te ahorra anotar uno por uno los movimientos que ya tienes en otro lado. Hay dos caminos: la cartola de tu banco, para una cuenta, y la plantilla de mifik, para traer todo de una vez (cuentas, movimientos, cuotas, deudas, gastos fijos y ahorros).

## Qué ves {#overview}

![La pantalla Importar con la plantilla y la lista de cuentas](shot:import/overview)

Arriba, la tarjeta de la plantilla para descargarla o subirla. Debajo, tus cuentas activas: toca una para importar algo solo en ella.

## Cómo se hace {#how}

### Importar la cartola del banco {#statement}

1. Toca la cuenta y elige **Importar cartola del banco**.
2. Sube el archivo `.xlsx` o `.csv` que descargaste de tu banco.
3. Revisa qué es cada columna: fecha, descripción, monto, cargo o abono. mifik lo adivina y tú lo puedes cambiar.
4. Las filas que no se pueden leer aparecen marcadas y no se importan.
5. Toca **Importar**.

### Usar la plantilla de mifik {#template}

1. Toca **Descargar plantilla**: vacía, o con tus datos actuales.
2. Llena las hojas en Excel. La hoja Instrucciones explica cada columna.
3. Toca **Subir plantilla**: verás qué se va a crear y cualquier problema, fila por fila.
4. Elige **Agregar** para sumar lo nuevo, o **Reemplazar todo** para dejar tu cuenta igual al archivo.

### Elegir cómo cuenta el saldo {#balance}

Por cada cuenta del archivo eliges si tu saldo actual **ya incluye** esos movimientos (el saldo de hoy no cambia) o si hay que **sumarlos**.

## Conviene saber {#good-to-know}

- mifik no detecta duplicados: si subes el mismo archivo dos veces, se importa dos veces.
- **Reemplazar todo** borra tus datos antes de cargar el archivo. Te pide escribir REEMPLAZAR para confirmar.
- El formato `.xls` antiguo no se puede leer: guárdalo como `.xlsx` o `.csv`.

## Relacionado {#related}

- [Movimientos](help:transactions)
- [Cuentas](help:accounts)
