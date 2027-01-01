-- A prepayment in the card's own currency now also writes an INCOME on the card, like paying a
-- statement does (20261110120000). This backfills it for the prepayments made before: one INCOME
-- per prepayment EXPENSE that has no pair yet, sharing its id as `settlementPairId`.
-- Data only: `settlesStatementId` keeps the row out of period sums, pool tallies and totals, so no
-- balance, `creditUsed` nor statement amount moves. Running it twice adds nothing.

-- Row ids are UUID v7 (Constitution VIII).
CREATE OR REPLACE FUNCTION pg_temp.prepayment_settlement_uuid_v7() RETURNS uuid AS $$
  SELECT encode(
    set_bit(
      set_bit(
        overlay(uuid_send(gen_random_uuid())
          PLACING substring(int8send(floor(extract(epoch FROM clock_timestamp()) * 1000)::bigint) FROM 3)
          FROM 1 FOR 6),
        52, 1),
      53, 1),
    'hex')::uuid
$$ LANGUAGE sql VOLATILE;

INSERT INTO "transaction" (
  "id", "userId", "bankAccountId", "type", "amount", "currency", "occurredAt", "categoryId",
  "description", "observation", "settlesStatementId", "prepaymentDeferred", "settlementPairId",
  "updatedAt"
)
SELECT
  pg_temp.prepayment_settlement_uuid_v7()::text, p."userId", a."id", 'INCOME', p."amount",
  p."currency", p."occurredAt", p."categoryId", COALESCE(f."name", p."description"),
  p."observation", s."id", p."prepaymentDeferred", p."id", CURRENT_TIMESTAMP
FROM "transaction" p
JOIN "credit-statement" s ON s."id" = p."prepaymentStatementId"
JOIN "bank-account" a ON a."id" = s."accountId" AND a."userId" = p."userId"
LEFT JOIN "bank-account" f ON f."id" = p."bankAccountId"
WHERE p."type" = 'EXPENSE'
  AND p."settlementPairId" IS NULL
  AND s."currency" = a."currency"
  AND p."currency" = a."currency";

UPDATE "transaction" p
SET "settlementPairId" = p."id"
WHERE p."settlementPairId" IS NULL
  AND EXISTS (
    SELECT 1 FROM "transaction" i WHERE i."settlementPairId" = p."id" AND i."id" <> p."id"
  );
