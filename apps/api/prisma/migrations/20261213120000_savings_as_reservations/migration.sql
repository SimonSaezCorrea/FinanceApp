-- Savings contributions become RESERVATIONS inside their account: the money never left, so no
-- "Ahorro" expense and no balance change. Undo what the previous model did to the data:
--   1. give each account back what its contributions took out,
--   2. take back what a "retirar a cuenta" close paid in (the money was never out),
--   3. delete those movements and clear the bookkeeping that pointed at them.
-- Safe beside the previous code during a deploy: with the pointers cleared it finds nothing to reverse.

UPDATE "bank-account" AS a
SET "currentBalance" = a."currentBalance" + s.total
FROM (
  SELECT t."bankAccountId" AS id, SUM(t."amount") AS total
  FROM "transaction" t
  WHERE t."savingsEntryId" IS NOT NULL AND t."type" = 'EXPENSE' AND t."bankAccountId" IS NOT NULL
  GROUP BY t."bankAccountId"
) s
WHERE a."id" = s.id;

UPDATE "bank-account" AS a
SET "currentBalance" = a."currentBalance" - s.total
FROM (
  SELECT t."bankAccountId" AS id, SUM(t."amount") AS total
  FROM "transaction" t
  WHERE t."savingsGoalId" IS NOT NULL AND t."type" = 'INCOME' AND t."bankAccountId" IS NOT NULL
  GROUP BY t."bankAccountId"
) s
WHERE a."id" = s.id;

DELETE FROM "transaction"
WHERE "savingsEntryId" IS NOT NULL
   OR ("savingsGoalId" IS NOT NULL AND "type" = 'INCOME');

UPDATE "savings-entry" SET "transactionId" = NULL WHERE "transactionId" IS NOT NULL;

UPDATE "savings-goal"
SET "closeTransactionId" = NULL, "closeAmount" = NULL
WHERE "closeTransactionId" IS NOT NULL;
