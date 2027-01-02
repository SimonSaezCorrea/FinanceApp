-- CreateEnum
CREATE TYPE "StatementAutoPayMode" AS ENUM ('INCLUDED', 'EXCLUDED');

-- AlterTable
ALTER TABLE "billing-settings" ADD COLUMN     "autoPayFromAccountId" TEXT,
ADD COLUMN     "autoPaySince" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "credit-statement" ADD COLUMN     "autoPaid" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "autoPayError" TEXT,
ADD COLUMN     "autoPayMode" "StatementAutoPayMode";

-- AlterTable
ALTER TABLE "transaction" ADD COLUMN     "statementPinned" BOOLEAN NOT NULL DEFAULT false;

-- CreateIndex
CREATE INDEX "billing-settings_autoPayFromAccountId_idx" ON "billing-settings"("autoPayFromAccountId");

-- AddForeignKey
ALTER TABLE "billing-settings" ADD CONSTRAINT "billing-settings_autoPayFromAccountId_fkey" FOREIGN KEY ("autoPayFromAccountId") REFERENCES "bank-account"("id") ON DELETE SET NULL ON UPDATE CASCADE;
