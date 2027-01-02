# Quickstart

1. `pnpm test:integration:local test/integration/domains/credit-statement test/e2e/domains/credit-statement test/e2e/domains/transaction test/e2e/domains/import`
2. En la app: cuenta de tarjeta → Facturación → «Se paga sola» → elegir cuenta. La facturación pendiente dice cuándo y desde dónde.
3. Con `CRONS_ENABLED=true`, generar una facturación que venza hoy: la revisión siguiente la paga con esa fecha.
4. Deshacer el pago: la facturación ofrece «Volver a pagar sola» y la revisión siguiente no la paga.
5. Anotar un gasto con fecha de una facturación pagada: aparece la pregunta. «El banco me cobró…» sube el pago y baja la cuenta de origen; «Va en la próxima» no toca la pagada, tampoco al sincronizar.
6. «Cuadrar con el banco»: escribir un monto mayor, anotar lo que falta y ver la diferencia llegar a cero.
