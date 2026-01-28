import fs from "fs/promises";
import { generateSHA256 } from "../../utils/hasher.js";
import {
  detectExactDuplicateForFile,
  detectNearDuplicateForFile,
} from "../incrementalHelper/duplicateFile.service.js";
import {  cleanupFromDuplicateGroups } from "../incrementalHelper/cleanupFromGroups.js";
import { detectInefficiencyForFile } from "../incrementalHelper/inefficienciesForFile.js";
import prisma from "../../../prisma.js";

import { bubbleUpStats } from "../treeBuilder.js"; // Import bubbleUpStats

export const handleFileChange = async ({ sessionId, affectedPath }) => {
  try {
    console.log("I am inside handle file change", affectedPath);

    // 1. Fetch old record to calculate size difference
    const oldRecord = await prisma.fileMeta.findUnique({
      where: {
        absolutePath_scanSessionId: {
          absolutePath: affectedPath,
          scanSessionId: sessionId,
        },
      },
    });

    if (oldRecord) {
      // Pehle purane duplicate groups se saaf karo kyunki hash/content change ho gaya hai
      await cleanupFromDuplicateGroups(oldRecord.id);
    }

    const stats = await fs.stat(affectedPath);
    if (stats.isDirectory()) return;

    // 2. Update File Metadata
    const fileMeta = await prisma.fileMeta.update({
      where: {
        absolutePath_scanSessionId: {
          absolutePath: affectedPath,
          scanSessionId: sessionId,
        },
      },
      data: {
        size: BigInt(stats.size),
        modifiedAt: stats.mtime,
        accessedAt: stats.atime,
      },
    });

    // --- BUBBLE UP & SESSION STATS LOGIC (Exactly like handleFileAdd) ---
    let sizeDiff = BigInt(0);
    if (oldRecord) {
      sizeDiff = BigInt(stats.size) - oldRecord.size;

      if (sizeDiff !== BigInt(0)) {
        // Update Session Total Size
        await prisma.scanSession.update({
          where: { id: sessionId },
          data: { totalSize: { increment: sizeDiff } },
        });

        // Bubble up to all parent folders
        if (oldRecord.parentId) {
          await bubbleUpStats(sessionId, oldRecord.parentId, sizeDiff, stats.mtime);
        }
      }
    }
    const newHash = await generateSHA256(affectedPath);

    await prisma.fileHash.update({
      where: {
        fileMetaId_hashType: {
          fileMetaId: fileMeta.id,
          hashType: "exact",
        },
      },
      data: { value: newHash },
    });

    // Re-analyze for duplicates
    await detectExactDuplicateForFile(sessionId, fileMeta.id, newHash);
    await detectNearDuplicateForFile(sessionId, fileMeta.id);

    console.log(`File Updated, Stats Bubbled & Re-analyzed: ${fileMeta.fileName} | Diff: ${sizeDiff} bytes`);
  } catch (err) {
    console.error("Error in handleFileChange:", err.message);
  }
};