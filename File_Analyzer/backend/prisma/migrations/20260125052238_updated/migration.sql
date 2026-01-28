/*
  Warnings:

  - You are about to drop the `FileOperationLog` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the column `deleted` on the `FileMeta` table. All the data in the column will be lost.
  - You are about to drop the column `mimeType` on the `FileMeta` table. All the data in the column will be lost.
  - You are about to drop the column `osGenerated` on the `FileMeta` table. All the data in the column will be lost.
  - You are about to drop the column `relativePath` on the `FileMeta` table. All the data in the column will be lost.

*/
-- DropTable
PRAGMA foreign_keys=off;
DROP TABLE "FileOperationLog";
PRAGMA foreign_keys=on;

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_FileMeta" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "scanSessionId" TEXT NOT NULL,
    "sourceType" TEXT NOT NULL,
    "absolutePath" TEXT,
    "externalFileId" TEXT,
    "externalParentId" TEXT,
    "parentId" TEXT,
    "fileName" TEXT NOT NULL,
    "extension" TEXT,
    "size" BIGINT NOT NULL,
    "createdAt" DATETIME NOT NULL,
    "modifiedAt" DATETIME NOT NULL,
    "accessedAt" DATETIME,
    "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "fileType" TEXT DEFAULT 'document',
    "isFolder" BOOLEAN NOT NULL DEFAULT false,
    "hidden" BOOLEAN NOT NULL DEFAULT false,
    "isIgnored" BOOLEAN NOT NULL DEFAULT false,
    "cloudVersionCount" INTEGER NOT NULL DEFAULT 1,
    "tags" TEXT,
    CONSTRAINT "FileMeta_scanSessionId_fkey" FOREIGN KEY ("scanSessionId") REFERENCES "ScanSession" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_FileMeta" ("absolutePath", "accessedAt", "cloudVersionCount", "createdAt", "extension", "externalFileId", "externalParentId", "fileName", "fileType", "hidden", "id", "isFolder", "modifiedAt", "parentId", "scanSessionId", "size", "sourceType", "tags", "updatedAt") SELECT "absolutePath", "accessedAt", "cloudVersionCount", "createdAt", "extension", "externalFileId", "externalParentId", "fileName", "fileType", "hidden", "id", "isFolder", "modifiedAt", "parentId", "scanSessionId", "size", "sourceType", "tags", "updatedAt" FROM "FileMeta";
DROP TABLE "FileMeta";
ALTER TABLE "new_FileMeta" RENAME TO "FileMeta";
CREATE INDEX "FileMeta_fileName_idx" ON "FileMeta"("fileName");
CREATE INDEX "FileMeta_size_idx" ON "FileMeta"("size");
CREATE UNIQUE INDEX "FileMeta_absolutePath_scanSessionId_key" ON "FileMeta"("absolutePath", "scanSessionId");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
