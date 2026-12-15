-- specs/044: a person's own categories live in the same table as the catalogue.
-- Expand only: every existing row keeps its `code`, so the previous code keeps working.
ALTER TABLE "category" ALTER COLUMN "code" DROP NOT NULL;
ALTER TABLE "category" ADD COLUMN "userId" TEXT;
ALTER TABLE "category" ADD COLUMN "name" TEXT;
ALTER TABLE "category" ADD COLUMN "icon" TEXT;
ALTER TABLE "category" ADD COLUMN "nameKey" TEXT;

ALTER TABLE "category"
  ADD CONSTRAINT "category_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- One or the other: a catalogue row (code, no owner) or a person's own (owner, name, icon, no code).
ALTER TABLE "category"
  ADD CONSTRAINT "category_catalogue_xor_own" CHECK (
    ("userId" IS NULL AND "code" IS NOT NULL AND "name" IS NULL AND "icon" IS NULL AND "nameKey" IS NULL)
    OR
    ("userId" IS NOT NULL AND "code" IS NULL AND "name" IS NOT NULL AND "icon" IS NOT NULL
       AND "nameKey" IS NOT NULL AND "isSystem" = false)
  );

CREATE INDEX "category_userId_idx" ON "category"("userId");
CREATE UNIQUE INDEX "category_userId_nameKey_key" ON "category"("userId", "nameKey") WHERE "userId" IS NOT NULL;
