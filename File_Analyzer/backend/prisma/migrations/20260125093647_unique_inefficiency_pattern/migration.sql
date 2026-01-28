/*
  Warnings:

  - A unique constraint covering the columns `[scanSessionId,patternType]` on the table `InefficiencyGroup` will be added. If there are existing duplicate values, this will fail.

*/
-- DropIndex
DROP INDEX "InefficiencyGroup_patternType_idx";

-- DropIndex
DROP INDEX "InefficiencyGroup_scanSessionId_idx";

-- CreateIndex
CREATE UNIQUE INDEX "InefficiencyGroup_scanSessionId_patternType_key" ON "InefficiencyGroup"("scanSessionId", "patternType");
