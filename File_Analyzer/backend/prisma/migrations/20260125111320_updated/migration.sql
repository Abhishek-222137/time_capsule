/*
  Warnings:

  - You are about to drop the column `targetLocation` on the `Recommendation` table. All the data in the column will be lost.

*/
-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Recommendation" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "fileMetaId" TEXT NOT NULL,
    "actionType" TEXT NOT NULL,
    "riskLevel" TEXT NOT NULL,
    "requiresConfirmation" BOOLEAN NOT NULL DEFAULT true,
    "reason" TEXT,
    CONSTRAINT "Recommendation_fileMetaId_fkey" FOREIGN KEY ("fileMetaId") REFERENCES "FileMeta" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_Recommendation" ("actionType", "fileMetaId", "id", "reason", "requiresConfirmation", "riskLevel") SELECT "actionType", "fileMetaId", "id", "reason", "requiresConfirmation", "riskLevel" FROM "Recommendation";
DROP TABLE "Recommendation";
ALTER TABLE "new_Recommendation" RENAME TO "Recommendation";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
