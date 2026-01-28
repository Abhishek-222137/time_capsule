import fs from "fs/promises";
import path from "path";
import { generateSHA256 } from "../../utils/hasher.js";
import prisma from "../../../prisma.js";
import {
  detectExactDuplicateForFile,
  detectNearDuplicateForFile,
} from "../incrementalHelper/duplicateFile.service.js";
import { detectNamingAnomaliesForBase } from "../incrementalHelper/namingAnomaliesForBase.js";
import { detectInefficiencyForFile } from "../incrementalHelper/inefficienciesForFile.js";
import { shouldIgnorePath } from "../../utils/ignore.util.js";
import { bubbleUpStats } from "../treeBuilder.js";
import { walk } from "../../utils/onBootSync.js";
import { determineFileType } from "../localScanner.service.js";
  
export const handleFileAdd = async ({ sessionId, affectedPath }) => {
  console.log("inside handle file add");
  
  if (shouldIgnorePath(affectedPath) && !(await fs.stat(affectedPath)).isDirectory())
    return;

  let stats;
  try {
    stats = await fs.stat(affectedPath);
  } catch (err) {
    console.error(`[WATCHER:ERR] Access Denied: ${affectedPath} | ${err.message}`);
    return;
  }

  const fileName = path.basename(affectedPath);
  const parentPath = path.dirname(affectedPath);
  const isIgnored = shouldIgnorePath(affectedPath);

  // 1. Parent Folder dhundo
  let parentFolder = await prisma.fileMeta.findFirst({
    where: {
      absolutePath: parentPath,
      scanSessionId: sessionId,
      isFolder: true,
    },
  });

  if (!parentFolder && parentPath !== "." && parentPath !== path.sep) {
    try {
      const pStats = await fs.stat(parentPath);
      parentFolder = await prisma.fileMeta.upsert({
        where: {
          absolutePath_scanSessionId: {
            absolutePath: parentPath,
            scanSessionId: sessionId,
          },
        },
        update: {}, // Kuch mat badlo agar exists
        create: {
          scanSessionId: sessionId,
          absolutePath: parentPath,
          fileName: path.basename(parentPath),
          isFolder: true,
          size: BigInt(0),
          sourceType: "local",
          createdAt: pStats.birthtime,
          modifiedAt: pStats.mtime,
          accessedAt: pStats.atime,
          fileType: "folder",
        },
      });
      console.log(`[WATCHER] Self-healed parent folder: ${parentPath}`);
    } catch (e) {
      console.warn(`[WATCHER] Could not self-heal parent: ${e.message}`);
    }
  }

  // Directory Detected ---
  if (stats.isDirectory()) {
    console.log(`[Watcher] Directory Detected: ${affectedPath} | Ignored: ${isIgnored}`);

    const currentFolder = await prisma.fileMeta.upsert({
      where: {
        absolutePath_scanSessionId: {
          absolutePath: affectedPath,
          scanSessionId: sessionId,
        },
      },
      update: {
        modifiedAt: stats.mtime,
        accessedAt: stats.atime,
        isIgnored: isIgnored,
      },
      create: {
        scanSessionId: sessionId,
        absolutePath: affectedPath,
        fileName,
        extension: path.extname(fileName),
        size: BigInt(0),
        isFolder: true,
        sourceType: "local",
        parentId: parentFolder ? parentFolder.id : null, // Ab parentFolder hamesha valid hoga
        createdAt: stats.birthtime,
        modifiedAt: stats.mtime,
        accessedAt: stats.atime,
        fileType: "folder",
        isIgnored: isIgnored,
      },
    });

    if (isIgnored) {
      console.log(`[WATCHER:IGNORE] Directory ${fileName} added to DB, but contents are skipped.`);
      await prisma.scanSession.update({
        where: { id: sessionId },
        data: { updatedAt: new Date(), totalFiles: { increment: 1 } },
      });
      return;
    }

    try {
      const subtree = await walk(sessionId, affectedPath, currentFolder.id);
      if (parentFolder) {
        await bubbleUpStats(sessionId, parentFolder.id, subtree.size, stats.mtime);
      }
      await prisma.scanSession.update({
        where: { id: sessionId },
        data: {
          totalFiles: { increment: subtree.count || 0 },
          totalSize: { increment: subtree.size },
        },
      });
    } catch (walkErr) {
      console.error(`[Watcher] Walk Failed for ${fileName}: ${walkErr.message}`);
    }
    return;
  }

  // File Detected ---
  if (isIgnored) return;

  const existingFile = await prisma.fileMeta.findUnique({
    where: {
      absolutePath_scanSessionId: {
        absolutePath: affectedPath,
        scanSessionId: sessionId,
      },
    },
  });

  const fileMeta = await prisma.fileMeta.upsert({
    where: {
      absolutePath_scanSessionId: {
        absolutePath: affectedPath,
        scanSessionId: sessionId,
      },
    },
    update: {
      size: BigInt(stats.size),
      modifiedAt: stats.mtime,
      accessedAt: stats.atime,
    },
    create: {
      scanSessionId: sessionId,
      absolutePath: affectedPath,
      fileName,
      extension: path.extname(fileName),
      size: BigInt(stats.size),
      createdAt: stats.birthtime,
      fileType: determineFileType(fileName),
      modifiedAt: stats.mtime,
      accessedAt: stats.atime,
      isFolder: false,
      sourceType: "local",
      parentId: parentFolder ? parentFolder.id : null,
    },
  });

  // Stats update logic (Decrement/Increment)
  let sizeDiff = BigInt(0);
  if (!existingFile) {
    sizeDiff = BigInt(stats.size);
    await prisma.scanSession.update({
      where: { id: sessionId },
      data: { totalFiles: { increment: 1 }, totalSize: { increment: sizeDiff } },
    });
  } else {
    sizeDiff = BigInt(stats.size) - existingFile.size;
    await prisma.scanSession.update({
      where: { id: sessionId },
      data: { totalSize: { increment: sizeDiff } },
    });
  }

  if (parentFolder && sizeDiff !== BigInt(0)) {
    await bubbleUpStats(sessionId, parentFolder.id, sizeDiff, stats.mtime);
  }

  // Hash & Analysis
  try {
    console.log("[SHA hashing]Started doing shah hashing ");
    
    const hash = await generateSHA256(affectedPath);
    console.log("[SHA hashing] [DONE] Finished doing shah hashing ",hash.substring(0,12));
    await prisma.fileHash.upsert({
      where: { fileMetaId_hashType: { fileMetaId: fileMeta.id, hashType: "exact" } },
      update: { value: hash },
      create: {
        fileMetaId: fileMeta.id,
        hashType: "exact",
        value: hash,
        algorithm: "sha256",
        sourceType: "local",
      },
    });
    await detectExactDuplicateForFile(sessionId, fileMeta.id, hash);
    await new Promise(resolve => setTimeout(resolve, 500));
    await detectNearDuplicateForFile(sessionId, fileMeta.id);
  } catch (err) {
    console.error(`[WATCHER:ERR] Analysis failed for ${fileName}: ${err.message}`);
  }
}; 
