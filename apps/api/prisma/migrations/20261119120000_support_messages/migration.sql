-- specs/042: messages a person writes to the team from the app. Expand only.

-- CreateEnum
CREATE TYPE "SupportMessageType" AS ENUM ('SUPPORT', 'ADVICE', 'CHANGE_REQUEST', 'BUG_REPORT', 'OTHER');

-- CreateEnum
CREATE TYPE "SupportMessageStatus" AS ENUM ('RECEIVED', 'IN_REVIEW', 'ANSWERED');

-- CreateEnum
CREATE TYPE "SupportErrorKind" AS ENUM ('CRASH', 'SERVER', 'NOT_FOUND');

-- CreateTable
CREATE TABLE "support-message" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "type" "SupportMessageType" NOT NULL,
    "subject" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "status" "SupportMessageStatus" NOT NULL DEFAULT 'RECEIVED',
    "answeredAt" TIMESTAMP(3),
    "section" TEXT,
    "appVersion" TEXT,
    "browser" TEXT,
    "errorKind" "SupportErrorKind",
    "errorCode" TEXT,
    "teamNotifiedAt" TIMESTAMP(3),
    "notifyAttempts" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "support-message_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "support-message_userId_createdAt_idx" ON "support-message"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "support-message_status_answeredAt_idx" ON "support-message"("status", "answeredAt");

-- CreateIndex
CREATE INDEX "support-message_teamNotifiedAt_idx" ON "support-message"("teamNotifiedAt");

-- AddForeignKey
ALTER TABLE "support-message" ADD CONSTRAINT "support-message_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- The team changes "status" by hand (no admin panel yet): keep "answeredAt" in step so the
-- 6-month purge of answered HELP messages never depends on someone remembering the date.
CREATE OR REPLACE FUNCTION "support_message_answered_at"() RETURNS trigger AS $$
BEGIN
  IF NEW."status" = 'ANSWERED' THEN
    IF NEW."answeredAt" IS NULL THEN
      NEW."answeredAt" := CURRENT_TIMESTAMP;
    END IF;
  ELSE
    NEW."answeredAt" := NULL;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "support-message_answered_at"
BEFORE UPDATE OF "status" ON "support-message"
FOR EACH ROW EXECUTE FUNCTION "support_message_answered_at"();
