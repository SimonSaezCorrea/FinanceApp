-- A person can hide a catalogue category and/or change the movement type it serves.
CREATE TABLE "category-preference" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "categoryId" TEXT NOT NULL,
  "hidden" BOOLEAN NOT NULL DEFAULT false,
  "kind" "CategoryKind",
  CONSTRAINT "category-preference_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "category-preference_userId_categoryId_key" ON "category-preference"("userId", "categoryId");
CREATE INDEX "category-preference_categoryId_idx" ON "category-preference"("categoryId");
ALTER TABLE "category-preference" ADD CONSTRAINT "category-preference_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "category-preference" ADD CONSTRAINT "category-preference_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "category"("id") ON DELETE CASCADE ON UPDATE CASCADE;
