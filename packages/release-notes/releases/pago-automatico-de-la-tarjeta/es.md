---
title: Tu tarjeta se paga sola
summary: Si tienes pago automático con tu banco, mifik registra el pago en su fecha, y corregir una facturación con gastos olvidados es mucho más fácil.
commits:
  - 58aafec7
  - a5a72807
  - 7fd8cdbb
---

## Nuevo

- **Pago automático**: actívalo en la Facturación de tu tarjeta y elige la cuenta de origen. En la fecha
  de pago, mifik registra el total. Puedes dejar fuera una facturación o deshacer el pago.
- **Gastos olvidados**: si anotas un gasto con fecha de una facturación cerrada, mifik te pregunta si el
  banco lo cobró en esa o si va en la próxima, y corrige el pago si hace falta.
- **Cuadrar con el banco**: escribe cuánto te cobró y mira cuánto falta por anotar.

## Mejoras

- **Requiere atención** avisa si un pago automático no se pudo registrar o dejó una cuenta en negativo.

## Correcciones

- Editar o eliminar un cargo financiero de la tarjeta ahora devuelve el cupo que usaba.
