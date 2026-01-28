import prisma from "../../prisma.js";
import { selectBaseFile } from "../utils/selectBaseFile.js";

export const detectInefficiencies = async (sessionId) => {
  const now = Date.now();
  let cursor = null;
  const batchSize = 1000;
  const groups = {
    unused_large_files: [],
    modified_not_opened: [],
    misplaced_media: [],
    old_archives: [],
    system_noise: [],
  };

  try {
    console.log(
      `[ANALYSIS: INEFFICIENCIES] Starting for session: ${sessionId}`,
    );

    while (true) {
      const filesBatch = await prisma.fileMeta.findMany({
        take: batchSize,
        skip: cursor ? 1 : 0,
        cursor: cursor ? { id: cursor } : undefined,
        where: {
          scanSessionId: sessionId,
          isFolder: false,
        },
        orderBy: { id: "asc" },
      });

      if (filesBatch.length === 0) break;

      // 2. Batch Processing
      for (const file of filesBatch) {
        try {
          const ageDays = diffDays(now, file.createdAt);
          const accessDays = file.accessedAt
            ? diffDays(now, file.accessedAt)
            : ageDays;
          const sizeMB = Number(file.size) / (1024 * 1024);
          const ext = (file.extension || "").toLowerCase();

          // I. Unused Large Files
          if (sizeMB > 500 && accessDays > 180) {
            groups.unused_large_files.push(file.id);
          }

          // II. Modified Frequently but Not Opened
          if (file.modifiedAt && file.accessedAt) {
            if (diffDays(file.modifiedAt, file.accessedAt) > 90) {
              groups.modified_not_opened.push(file.id);
            }
          }

          // III. Misplaced Media
          if (
            ["video", "image"].includes(file.fileType) &&
            sizeMB > 100 &&
            isSystemPath(file.absolutePath)
          ) {
            groups.misplaced_media.push(file.id);
          }

          // IV. Old Archives / Backups
          if ([".zip", ".rar", ".bak", ".tmp", ".old"].includes(ext)) {
            if (ageDays > 180 && accessDays > 180) {
              groups.old_archives.push(file.id);
            }
          }

          // V. System Noise
          if (
            [".ds_store", "thumbs.db"].includes(file.fileName.toLowerCase())
          ) {
            groups.system_noise.push(file.id);
          }
        } catch (fileErr) {
          console.error(
            `[FILE_ERROR] Skipping analysis for ${file.fileName}: ${fileErr.message}`,
          );
        }
      }

      // Cursor update for next loop
      cursor = filesBatch[filesBatch.length - 1].id;
    }
    console.log("[DB_UPDATE] Saving inefficiency patterns...");
    for (const [patternType, fileIds] of Object.entries(groups)) {
      if (fileIds.length === 0) continue;

      try {
        await upsertInefficiencyGroup({
          sessionId,
          patternType,
          fileIds,
          reason: getReason(patternType),
        });
        console.log(
          `[SAVED] Pattern: ${patternType} | Files: ${fileIds.length}`,
        );
      } catch (dbErr) {
        console.error(
          `[DB_ERROR] Failed to save group ${patternType}:`,
          dbErr.message,
        );
      }
    }

    console.log(`[ANALYSIS: INEFFICIENCIES] Completed.`);
  } catch (error) {
    console.error("[FATAL_ERROR] detectInefficiencies failed:", error);
    throw error;
  }
};

const diffDays = (a, b) => {
  if (!a || !b) return 0;
  return Math.abs(new Date(a) - new Date(b)) / (1000 * 60 * 60 * 24);
};

const isSystemPath = (filePath = "") =>
  /node_modules|src|bin|lib|system|dist|build/i.test(filePath);

const getReason = (type) => {
  const reasons = {
    unused_large_files: "Large files not accessed for a long time.",
    modified_not_opened: "Files updated frequently but rarely opened.",
    misplaced_media: "Large media files found inside system/code folders.",
    old_archives: "Old backup/archive files consuming space.",
    system_noise: "System-generated clutter files.",
  };
  return reasons[type] || "Generic inefficiency.";
};

const upsertInefficiencyGroup = async ({
  sessionId,
  patternType,
  fileIds,
  reason,
}) => {
  const jsonFileIds = JSON.stringify(fileIds);

  // Fetch files to select the best one
  const files = await prisma.fileMeta.findMany({
    where: { id: { in: fileIds } },
  });

  const baseFile = selectBaseFile(files);

  await prisma.inefficiencyGroup.upsert({
    where: {
      scanSessionId_patternType: {
        scanSessionId: sessionId,
        patternType: patternType,
      },
    },
    update: {
      fileIds: jsonFileIds,
    },
    create: {
      scanSessionId: sessionId,
      patternType,
      reason,
      fileIds: jsonFileIds,
      baseFileName: baseFile?.fileName,
    },
  });
};
