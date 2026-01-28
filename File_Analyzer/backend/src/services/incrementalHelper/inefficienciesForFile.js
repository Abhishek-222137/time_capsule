import prisma from "../../../prisma.js";

export const detectInefficiencyForFile = async (sessionId, fileId) => {
  try {
    const file = await prisma.fileMeta.findUnique({ where: { id: fileId } });
    if (!file || file.isFolder) return;

    console.log(`[INEFFICIENCY] Checking patterns for: ${file.fileName}`);

    const now = Date.now();
    const ageDays = diffDays(now, file.createdAt);
    const accessDays = file.accessedAt ? diffDays(now, file.accessedAt) : ageDays;
    const sizeMB = Number(file.size) / (1024 * 1024);

    const detectedPatterns = [];

    // Gigantic unused file (>500MB & >6 Months old)
    if (sizeMB > 500 && accessDays > 180) {
      detectedPatterns.push("unused_large_files");
    }

    //Modified but not Opened (Modified long ago but never accessed since)
    if (
      file.modifiedAt &&
      file.accessedAt &&
      diffDays(file.modifiedAt, file.accessedAt) > 90
    ) {
      detectedPatterns.push("modified_not_opened");
    }

    //  Misplaced Media (Videos/Images in System Folders)
    if (
      ["video", "image"].includes(file.fileType) &&
      sizeMB > 100 &&
      isSystemPath(file.absolutePath)
    ) {
      detectedPatterns.push("misplaced_media");
    }

    // Old Archives
    if ([".zip", ".rar", ".bak", ".tmp", ".old"].includes(file.extension?.toLowerCase())) {
      if (ageDays > 180 && accessDays > 180) {
        detectedPatterns.push("old_archives");
      }
    }

    //  System Noise (Clutter)
    if ([".ds_store", "thumbs.db"].includes(file.fileName.toLowerCase())) {
      detectedPatterns.push("system_noise");
    }

    if (detectedPatterns.length === 0) return;

    // Process each detected pattern
    for (const patternType of detectedPatterns) {
      const existingGroup = await prisma.inefficiencyGroup.findFirst({
        where: {
          scanSessionId: sessionId,
          patternType: patternType,
        },
      });

      if (existingGroup) {
        console.log(`[INEFFICIENCY] existing group found`);

        let currentIds = [];
        try {
          currentIds = JSON.parse(existingGroup.fileIds || "[]");
        } catch (e) {
          currentIds = [];
        }

        if (!currentIds.includes(fileId)) {
          currentIds.push(fileId);

          await prisma.inefficiencyGroup.update({
            where: { id: existingGroup.id },
            data: {
              fileIds: JSON.stringify(currentIds),
            },
          });
        }
      } else {
        console.log(`[INEFFICIENCY] new  group made`);

        await prisma.inefficiencyGroup.create({
          data: {
            scanSessionId: sessionId,
            patternType: patternType,
            reason: getReason(patternType),
            fileIds: JSON.stringify([fileId]),
          },
        });
      }
    }
  } catch (error) {
    console.error(`[ERROR][INEFFICIENCY] Failed for file ${fileId}:`, error.message);
  }
};

// --- Utils & Helpers ---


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
  return reasons[type] || "General storage inefficiency detected.";
};