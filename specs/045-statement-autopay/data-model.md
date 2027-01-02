# Data model

Migración `20270102120000_statement_autopay` (solo agrega; el código anterior sigue funcionando).

## `billing-settings`

| Columna                | Tipo                                 | Regla                                       |
| ---------------------- | ------------------------------------ | ------------------------------------------- |
| `autoPayFromAccountId` | `text?` FK `bank-account`, `SetNull` | origen; nulo con `autoPaySince` = falta una |
| `autoPaySince`         | `timestamp?`                         | activo ⇔ no nulo                            |

Origen válido: de la misma persona, `ACTIVE`, misma moneda que la tarjeta, no `CREDIT_CARD`. Se comprueba al guardar y otra vez al pagar.

## `credit-statement`

| Columna        | Tipo                         | Regla                              |
| -------------- | ---------------------------- | ---------------------------------- |
| `autoPayMode`  | enum `StatementAutoPayMode?` | `INCLUDED`, `EXCLUDED` o nulo      |
| `autoPaid`     | `boolean` default `false`    | el pago vigente lo registró la app |
| `autoPayError` | `text?`                      | código del último intento fallido  |

Estado derivado (`autoPayStatus`), nunca guardado: `SCHEDULED`, `EXCLUDED`, `NOT_COVERED` (venció antes de activar), `OTHER_CURRENCY`, `NO_SOURCE`. Solo para facturaciones cerradas sin liquidar, con fecha de pago y con el pago automático activo.

Transiciones: pagar → `autoPaid` según quién pagó, error nulo · deshacer → `autoPaid=false`, `EXCLUDED` · cambiar fechas → error nulo.

## `transaction`

| Columna           | Tipo                      | Regla                                                                             |
| ----------------- | ------------------------- | --------------------------------------------------------------------------------- |
| `statementPinned` | `boolean` default `false` | la persona decidió su facturación; se apaga al cambiar de cuenta o de facturación |
