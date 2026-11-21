-- AlterTable
ALTER TABLE "user" ADD COLUMN     "helpSeenSections" TEXT[] DEFAULT ARRAY[]::TEXT[];
