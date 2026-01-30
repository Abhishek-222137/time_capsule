import prisma from "../../../prisma.js";
import { cleanupEverywhere } from "../incrementalHelper/cleanupFromGroups.js";
import { bubbleUpStats } from "../treeBuilder.js"; // Import zaroori hai

export const handleFileDelete = async ({ sessionId, affectedPath }) => {
  console.log("inside handle file delete", sessionId, affectedPath);
  
  const file = await prisma.fileMeta.findUnique({
    where: { absolutePath_scanSessionId: { absolutePath: affectedPath, scanSessionId: sessionId } }
  });

  if (!file) {
    console.log(`[WATCHER] Delete ignored: File record not found in DB for ${affectedPath}`);
    return;
  }

  const sizeToRemove = BigInt(file.size) * BigInt(-1); 

  await prisma.$transaction([
    prisma.deletedRecord.create({
      data: { fileId: file.id, scanSessionId: sessionId }
    }),
    prisma.fileMeta.delete({ where: { id: file.id } }),
    prisma.scanSession.update({
      where: { id: sessionId },
      data: {
        totalFiles: { decrement: 1 },
        totalSize: { decrement: file.size } // Session table update
      }
    })
  ]);

  if (file.parentId) {
    // sizeToRemove negative hai, isliye parent folders ka size kam ho jayega
    await bubbleUpStats(sessionId, file.parentId, sizeToRemove, new Date());
  }

  await cleanupEverywhere(file.id);
  console.log(`[WATCHER] Sync-tracked delete & Bubbled Down for: ${affectedPath} | Removed: ${file.size} bytes`);
};