-- A fixed expense can record its own movement on each due date (`RecurringExpense.autoRecord`).
-- Expand only.
ALTER TABLE "recurring-expense"
  ADD COLUMN "autoRecord" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "autoRecordedThrough" TIMESTAMP(3),
  ADD COLUMN "autoRecordError" TEXT;

-- Existing series start recording too, from the day this runs (Chile's calendar day): everything up
-- to yesterday counts as taken care of, so a series that began a year ago gets no past movement.
-- Only those that can: the same rule as `recurring.autoRecordProblem`, on an active account.
UPDATE "recurring-expense" r
SET "autoRecord" = true,
    "autoRecordedThrough" =
      date_trunc('day', now() AT TIME ZONE 'America/Santiago') - interval '1 day'
FROM "bank-account" a
WHERE a."id" = r."bankAccountId"
  AND a."status" = 'ACTIVE'
  AND (
    (a."type" = 'CREDIT_CARD' AND r."cardId" IS NOT NULL)
    OR (a."type" <> 'CREDIT_CARD' AND a."currency" = r."currency")
  )
  AND (
    r."cardId" IS NULL
    OR EXISTS (
      SELECT 1 FROM "card-account" c
      WHERE c."id" = r."cardId" AND c."accountId" = a."id" AND c."isActive"
    )
  );
