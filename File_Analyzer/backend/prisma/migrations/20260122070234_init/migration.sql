-- CreateTable
CREATE TABLE "ScanSession" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "sources" TEXT NOT NULL,
    "scanName" TEXT NOT NULL,
    "localRootPaths" TEXT,
    "driveRootFolderIds" TEXT,
    "status" TEXT NOT NULL DEFAULT 'scanning',
    "scanType" TEXT NOT NULL DEFAULT 'full',
    "totalFiles" INTEGER NOT NULL DEFAULT 0,
    "totalSize" BIGINT NOT NULL DEFAULT 0,
    "startTime" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endTime" DATETIME,
    "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "ExternalAccount" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "provider" TEXT NOT NULL DEFAULT 'google_drive',
    "userEmail" TEXT NOT NULL,
    "accessToken" TEXT NOT NULL,
    "refreshToken" TEXT NOT NULL,
    "scope" TEXT NOT NULL,
    "lastChangeToken" TEXT,
    "lastSyncedAt" DATETIME,
    "connectedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "status" TEXT NOT NULL DEFAULT 'active'
);

-- CreateTable
CREATE TABLE "FileMeta" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "scanSessionId" TEXT NOT NULL,
    "sourceType" TEXT NOT NULL,
    "absolutePath" TEXT,
    "relativePath" TEXT,
    "externalFileId" TEXT,
    "externalParentId" TEXT,
    "parentId" TEXT,
    "fileName" TEXT NOT NULL,
    "extension" TEXT,
    "size" BIGINT NOT NULL,
    "mimeType" TEXT,
    "createdAt" DATETIME NOT NULL,
    "modifiedAt" DATETIME NOT NULL,
    "accessedAt" DATETIME,
    "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "fileType" TEXT NOT NULL DEFAULT 'document',
    "isFolder" BOOLEAN NOT NULL DEFAULT false,
    "hidden" BOOLEAN NOT NULL DEFAULT false,
    "osGenerated" BOOLEAN NOT NULL DEFAULT false,
    "cloudVersionCount" INTEGER NOT NULL DEFAULT 1,
    "deleted" BOOLEAN NOT NULL DEFAULT false,
    "tags" TEXT,
    CONSTRAINT "FileMeta_scanSessionId_fkey" FOREIGN KEY ("scanSessionId") REFERENCES "ScanSession" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "DeletedRecord" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "fileId" TEXT NOT NULL,
    "scanSessionId" TEXT NOT NULL,
    "deletedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "FileHash" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "fileMetaId" TEXT NOT NULL,
    "sourceType" TEXT NOT NULL,
    "hashType" TEXT NOT NULL,
    "algorithm" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "computedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "FileHash_fileMetaId_fkey" FOREIGN KEY ("fileMetaId") REFERENCES "FileMeta" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "DuplicateGroup" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "scanSessionId" TEXT NOT NULL,
    "duplicateType" TEXT NOT NULL,
    "contentType" TEXT NOT NULL,
    "fileIds" TEXT NOT NULL,
    "crossSource" BOOLEAN NOT NULL DEFAULT false,
    "similarityScore" REAL,
    "potentialSaving" BIGINT NOT NULL DEFAULT 0,
    "recommendedKeepFileId" TEXT,
    CONSTRAINT "DuplicateGroup_scanSessionId_fkey" FOREIGN KEY ("scanSessionId") REFERENCES "ScanSession" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "NamingAnomaly" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "scanSessionId" TEXT NOT NULL,
    "baseName" TEXT NOT NULL,
    "anomalyType" TEXT NOT NULL,
    "severity" TEXT NOT NULL,
    "fileIds" TEXT NOT NULL,
    "suggestedPattern" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "NamingAnomaly_scanSessionId_fkey" FOREIGN KEY ("scanSessionId") REFERENCES "ScanSession" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "InefficiencyGroup" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "scanSessionId" TEXT NOT NULL,
    "patternType" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "fileIds" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "InefficiencyGroup_scanSessionId_fkey" FOREIGN KEY ("scanSessionId") REFERENCES "ScanSession" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Recommendation" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "fileMetaId" TEXT NOT NULL,
    "actionType" TEXT NOT NULL,
    "targetLocation" TEXT,
    "riskLevel" TEXT NOT NULL,
    "requiresConfirmation" BOOLEAN NOT NULL DEFAULT true,
    "reason" TEXT,
    CONSTRAINT "Recommendation_fileMetaId_fkey" FOREIGN KEY ("fileMetaId") REFERENCES "FileMeta" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "FileOperationLog" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "fileMetaId" TEXT NOT NULL,
    "sourceType" TEXT NOT NULL,
    "operation" TEXT NOT NULL,
    "oldLocation" TEXT,
    "newLocation" TEXT,
    "status" TEXT NOT NULL,
    "timestamp" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "error" TEXT,
    CONSTRAINT "FileOperationLog_fileMetaId_fkey" FOREIGN KEY ("fileMetaId") REFERENCES "FileMeta" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "FileMeta_fileName_idx" ON "FileMeta"("fileName");

-- CreateIndex
CREATE INDEX "FileMeta_size_idx" ON "FileMeta"("size");

-- CreateIndex
CREATE UNIQUE INDEX "FileMeta_absolutePath_scanSessionId_key" ON "FileMeta"("absolutePath", "scanSessionId");

-- CreateIndex
CREATE INDEX "DeletedRecord_scanSessionId_idx" ON "DeletedRecord"("scanSessionId");

-- CreateIndex
CREATE INDEX "DeletedRecord_deletedAt_idx" ON "DeletedRecord"("deletedAt");

-- CreateIndex
CREATE INDEX "FileHash_value_idx" ON "FileHash"("value");

-- CreateIndex
CREATE INDEX "FileHash_fileMetaId_idx" ON "FileHash"("fileMetaId");

-- CreateIndex
CREATE UNIQUE INDEX "FileHash_fileMetaId_hashType_key" ON "FileHash"("fileMetaId", "hashType");

-- CreateIndex
CREATE INDEX "NamingAnomaly_scanSessionId_idx" ON "NamingAnomaly"("scanSessionId");

-- CreateIndex
CREATE INDEX "NamingAnomaly_baseName_idx" ON "NamingAnomaly"("baseName");

-- CreateIndex
CREATE INDEX "InefficiencyGroup_scanSessionId_idx" ON "InefficiencyGroup"("scanSessionId");

-- CreateIndex
CREATE INDEX "InefficiencyGroup_patternType_idx" ON "InefficiencyGroup"("patternType");
