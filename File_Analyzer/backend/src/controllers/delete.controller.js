import prisma from "../../prisma.js";
import fs from "fs/promises";
import { cleanupEverywhere } from "../services/incrementalHelper/cleanupFromGroups.js";
import trash from "trash";

export const bulkDeleteFiles = async (req, res) => {
  try {
    console.log("we are inside bulkDeleteFiles");
    console.log(req.body);

    const { fileIds, sessionId, mode } = req.body;
    fileIds.map((i) => console.log(i));
    const files = await prisma.fileMeta.findMany({
      where: { id: { in: fileIds }, scanSessionId: sessionId },
    });

    for (const file of files) {
      //Physical Delete
      if (mode === "permanent") {
        await fs
          .unlink(file.absolutePath)
          .catch((err) => console.log("File already gone"));
      } else {
        await trash(file.absolutePath);
      }

      await prisma.$transaction([
        prisma.deletedRecord.create({
          data: { fileId: file.id, scanSessionId: sessionId },
        }), 
        prisma.fileMeta.delete({ where: { id: file.id } }),
        prisma.scanSession.update({
          where: { id: sessionId },
          data: {
            totalFiles: { decrement: 1 },
            totalSize: { decrement: file.size }, 
          },
        }),
      ]);

      await cleanupEverywhere(file.id);
    }

    res.json({
      success: true,
      message: `${mode} delete successful and tracked`,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

export const deleteSession = async (req, res) => {
  try {
    const { sessionId } = req.params;

    console.log(`[DeleteSession] Starting deletion for session: ${sessionId}`);

    // Check if session exists
    const session = await prisma.scanSession.findUnique({
      where: { id: sessionId },
    });

    if (!session) {
      return res.status(404).json({
        success: false,
        message: "Session not found",
      });
    }

    // Start transaction to delete everything related to this session
    await prisma.$transaction(
      async (tx) => {
        // 1. Delete all DuplicateGroups (no cascade delete defined)
        console.log(`[DeleteSession] Deleting DuplicateGroups...`);
        const duplicateGroupsDeleted = await tx.duplicateGroup.deleteMany({
          where: { scanSessionId: sessionId },
        });
        console.log(
          `[DeleteSession] Deleted ${duplicateGroupsDeleted.count} DuplicateGroups`,
        );

        // 2. Delete all DeletedRecords
        console.log(`[DeleteSession] Deleting DeletedRecords...`);
        const deletedRecordsRemoved = await tx.deletedRecord.deleteMany({
          where: { scanSessionId: sessionId },
        });
        console.log(
          `[DeleteSession] Deleted ${deletedRecordsRemoved.count} DeletedRecords`,
        );

        // 3. Delete all NamingAnomalies (has cascade delete, but we do it explicitly)
        console.log(`[DeleteSession] Deleting NamingAnomalies...`);
        const namingAnomaliesDeleted = await tx.namingAnomaly.deleteMany({
          where: { scanSessionId: sessionId },
        });
        console.log(
          `[DeleteSession] Deleted ${namingAnomaliesDeleted.count} NamingAnomalies`,
        );

        // 4. Delete all InefficiencyGroups (has cascade delete, but we do it explicitly)
        console.log(`[DeleteSession] Deleting InefficiencyGroups...`);
        const inefficiencyGroupsDeleted = await tx.inefficiencyGroup.deleteMany(
          {
            where: { scanSessionId: sessionId },
          },
        );
        console.log(
          `[DeleteSession] Deleted ${inefficiencyGroupsDeleted.count} InefficiencyGroups`,
        );

        // 5. Delete all FileMeta entries (has cascade delete on Recommendations and FileHash)
        console.log(`[DeleteSession] Deleting FileMeta entries...`);
        const filesDeleted = await tx.fileMeta.deleteMany({
          where: { scanSessionId: sessionId },
        });
        console.log(`[DeleteSession] Deleted ${filesDeleted.count} FileMeta entries`);

        // 6. Finally, delete the ScanSession itself
        console.log(`[DeleteSession] Deleting ScanSession...`);
        const sessionDeleted = await tx.scanSession.delete({
          where: { id: sessionId },
        });
        console.log(`[DeleteSession] Session deleted successfully`);

        return {
          duplicateGroups: duplicateGroupsDeleted.count,
          deletedRecords: deletedRecordsRemoved.count,
          namingAnomalies: namingAnomaliesDeleted.count,
          inefficiencyGroups: inefficiencyGroupsDeleted.count,
          files: filesDeleted.count,
          session: sessionDeleted,
        };
      },
      {
        timeout: 60000, // 60 second timeout for large sessions
      },
    );

    res.json({
      success: true,
      message: `Session ${sessionId} and all related data deleted successfully`,
    });
  } catch (err) {
    console.error(`[DeleteSession] Error: ${err.message}`);
    res.status(500).json({
      success: false,
      error: err.message,
    });
  }
};
