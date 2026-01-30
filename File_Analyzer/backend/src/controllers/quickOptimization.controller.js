import prisma from "../../prisma.js";
import path from "path";
import {
  calculatePHashSimilarity,
  calculateSimHashSimilarity,
} from "../services/duplicate.service.js";
import { cleanupEverywhere } from "../services/incrementalHelper/cleanupFromGroups.js";

export const getQuickOptimizationPreview = async (req, res) => {
  try {
    const { sessionId } = req.params;

    console.log(
      `[QuickOpt] Generating optimization preview for session: ${sessionId}`,
    );

    const session = await prisma.scanSession.findUnique({
      where: { id: sessionId },
    });

    if (!session) {
      return res.status(404).json({ error: "Session not found" });
    }

    const preview = {
      sessionId,
      summary: {
        totalRedundantFiles: 0,
        totalSizeToFree: "0",
        categories: [],
      },
      categories: {
        exactDuplicates: [],
        nearDuplicates: [],
        namingAnomalies: [],
        inefficiencies: [],
      },
      fileIdsToDelete: [],
    };

    // EXACT DUPLICATES - RUNTIME ANALYSIS =====
    const exactDeleteIds = await analyzeExactDuplicates(
      sessionId,
      preview.categories.exactDuplicates,
    );

    // NEAR DUPLICATES - RUNTIME ANALYSIS =====
    const nearDeleteIds = await analyzeNearDuplicates(
      sessionId,
      preview.categories.nearDuplicates,
    );

    //  NAMING ANOMALIES - RUNTIME ANALYSIS =====
    const anomalyDeleteIds = await analyzeNamingAnomalies(
      sessionId,
      preview.categories.namingAnomalies,
    );

    // INEFFICIENCIES - RUNTIME ANALYSIS =====
    const ineffDeleteIds = await analyzeInefficiencies(
      sessionId,
      preview.categories.inefficiencies,
    );

    // Compile final
    const finalDeleteIds = [
      ...new Set([
        ...exactDeleteIds,
        ...nearDeleteIds,
        ...anomalyDeleteIds,
        ...ineffDeleteIds,
      ]),
    ];

    // Calculate total size
    const filesToDelete = await prisma.fileMeta.findMany({
      where: { id: { in: finalDeleteIds } },
      select: { id: true, size: true },
    });

    const totalSize = filesToDelete.reduce(
      (sum, f) => sum + BigInt(f.size),
      BigInt(0),
    );

    preview.summary.totalRedundantFiles = finalDeleteIds.length;
    preview.summary.totalSizeToFree = totalSize.toString();
    preview.summary.categories = [
      {
        name: "Exact Duplicates",
        count: exactDeleteIds.length,
        size:
          exactDeleteIds.length > 0
            ? filesToDelete
                .filter((f) => exactDeleteIds.includes(f.id))
                .reduce((sum, f) => sum + BigInt(f.size), BigInt(0))
                .toString()
            : "0",
      },
      {
        name: "Near Duplicates",
        count: nearDeleteIds.length,
        size:
          nearDeleteIds.length > 0
            ? filesToDelete
                .filter((f) => nearDeleteIds.includes(f.id))
                .reduce((sum, f) => sum + BigInt(f.size), BigInt(0))
                .toString()
            : "0",
      },
      {
        name: "Naming Anomalies",
        count: anomalyDeleteIds.length,
        size:
          anomalyDeleteIds.length > 0
            ? filesToDelete
                .filter((f) => anomalyDeleteIds.includes(f.id))
                .reduce((sum, f) => sum + BigInt(f.size), BigInt(0))
                .toString()
            : "0",
      },
      {
        name: "Inefficiencies",
        count: ineffDeleteIds.length,
        size:
          ineffDeleteIds.length > 0
            ? filesToDelete
                .filter((f) => ineffDeleteIds.includes(f.id))
                .reduce((sum, f) => sum + BigInt(f.size), BigInt(0))
                .toString()
            : "0",
      },
    ];

    preview.fileIdsToDelete = finalDeleteIds;

    console.log(
      `[QuickOpt] Preview ready: ${finalDeleteIds.length} files, ${totalSize} bytes to free`,
    );

    res.json(preview);
  } catch (err) {
    console.error("[QuickOpt] Error:", err);
    res.status(500).json({ error: err.message });
  }
};

// ===== BASE REFERENCE SELECTION =====
function selectBaseFile(files) {
  if (!files || files.length === 0) return null;

  const sorted = [...files].sort((a, b) => {
    // 1. Newest modifiedAt (most recently worked on)
    const modDiff = new Date(b.modifiedAt || 0) - new Date(a.modifiedAt || 0);
    if (modDiff !== 0) return modDiff;

    // 2. Shortest path depth (less nested = more important)
    const depthA = (a.absolutePath || "").split("/").length;
    const depthB = (b.absolutePath || "").split("/").length;
    if (depthA !== depthB) return depthA - depthB;

    // 3. Cleanest name (no "copy", "v1", "(1)", etc.)
    const copyPattern = /[-_\s](copy|v\d+|\(\d+\))/i;
    const aHasCopyMarker = copyPattern.test(a.fileName);
    const bHasCopyMarker = copyPattern.test(b.fileName);
    if (aHasCopyMarker !== bHasCopyMarker) return aHasCopyMarker ? 1 : -1;

    // 4. Recently accessed (tie-breaker)
    const accessDiff =
      new Date(b.accessedAt || 0) - new Date(a.accessedAt || 0);
    if (accessDiff !== 0) return accessDiff;

    // 5. Oldest created (original source)
    return new Date(a.createdAt) - new Date(b.createdAt);
  });

  return sorted[0];
}

// ===== RUNTIME ANALYSIS FUNCTIONS =====

async function analyzeExactDuplicates(sessionId, outputArray) {
  const targetFiles = await prisma.fileMeta.findMany({
    where: {
      scanSessionId: sessionId,
      isFolder: false,
    },
    select: {
      id: true,
      fileName: true,
      absolutePath: true,
      size: true,
      sourceType: true,
      extension: true,
      fileType: true,
      modifiedAt: true,
      createdAt: true,
      accessedAt: true,
      hashes: {
        where: { hashType: "exact" },
        select: { value: true },
      },
    },
  });

  if (!targetFiles.length) return [];

  const hashMap = {};
  targetFiles.forEach((file) => {
    const hashValue = file.hashes[0]?.value;
    if (hashValue) {
      if (!hashMap[hashValue]) hashMap[hashValue] = [];
      hashMap[hashValue].push(file);
    }
  });

  const deleteIds = [];

  Object.entries(hashMap).forEach(([hash, files]) => {
    if (files.length > 1) {
      const baseFile = selectBaseFile(files);
      const duplicates = files.filter((f) => f.id !== baseFile.id);

      deleteIds.push(...duplicates.map((f) => f.id));

      const deleteSize = duplicates.reduce(
        (sum, f) => sum + BigInt(f.size),
        BigInt(0),
      );

      outputArray.push({
        baseName: baseFile.fileName,
        baseFile: {
          id: baseFile.id,
          name: baseFile.fileName,
          path: baseFile.absolutePath,
          size: baseFile.size.toString(),
        },
        duplicates: duplicates.map((f) => ({
          id: f.id,
          name: f.fileName,
          path: f.absolutePath,
          size: f.size.toString(),
        })),
        totalSizeToFree: deleteSize.toString(),
      });
    }
  });

  return deleteIds;
}

async function analyzeNearDuplicates(sessionId, outputArray) {
  const targetHashes = await prisma.fileHash.findMany({
    where: {
      hashType: "near_field",
      file: {
        scanSessionId: sessionId,
        isFolder: false,
      },
    },
    select: {
      fileMetaId: true,
      value: true,
      algorithm: true,
      file: {
        select: {
          id: true,
          fileName: true,
          absolutePath: true,
          size: true,
          sourceType: true,
          extension: true,
          modifiedAt: true,
          fileType: true,
          createdAt: true,
          accessedAt: true,
        },
      },
    },
  });

  if (targetHashes.length < 2) return [];

  const groups = [];
  const deleteIds = [];

  for (const current of targetHashes) {
    let addedToGroup = false;

    for (const group of groups) {
      if (current.algorithm !== group.algorithm) continue;

      let similarity = 0;
      if (current.algorithm === "phash") {
        similarity = calculatePHashSimilarity(current.value, group.leaderHash);
      } else {
        similarity = calculateSimHashSimilarity(
          current.value,
          group.leaderHash,
        );
      }

      if (similarity > 0.85) {
        group.files.push(current.file);
        group.maxSimilarity = Math.max(group.maxSimilarity, similarity);
        addedToGroup = true;
        break;
      }
    }

    if (!addedToGroup) {
      groups.push({
        leaderHash: current.value,
        algorithm: current.algorithm,
        files: [current.file],
        type: current.file.fileType,
        maxSimilarity: 0,
      });
    }
  }

  // Filter and format
  groups
    .filter((g) => g.files.length > 1)
    .forEach((g) => {
      const baseFile = selectBaseFile(g.files);
      const nearDuplicates = g.files.filter((f) => f.id !== baseFile.id);

      deleteIds.push(...nearDuplicates.map((f) => f.id));

      const deleteSize = nearDuplicates.reduce(
        (sum, f) => sum + BigInt(f.size),
        BigInt(0),
      );

      outputArray.push({
        baseName: baseFile.fileName,
        similarity: (g.maxSimilarity * 100).toFixed(0) + "%",
        baseFile: {
          id: baseFile.id,
          name: baseFile.fileName,
          path: baseFile.absolutePath,
          size: baseFile.size.toString(),
        },
        nearDuplicates: nearDuplicates.map((f) => ({
          id: f.id,
          name: f.fileName,
          path: f.absolutePath,
          size: f.size.toString(),
        })),
        totalSizeToFree: deleteSize.toString(),
      });
    });

  return deleteIds;
}

async function analyzeNamingAnomalies(sessionId, outputArray) {
  const files = await prisma.fileMeta.findMany({
    where: {
      scanSessionId: sessionId,
      isFolder: false,
    },
    select: {
      id: true,
      fileName: true,
      absolutePath: true,
      size: true,
      sourceType: true,
      createdAt: true,
      modifiedAt: true,
      accessedAt: true,
    },
  });

  if (!files.length) return [];

  const knownExtensionless = [
    "dockerfile",
    "makefile",
    "jenkinsfile",
    ".env",
    ".gitignore",
    "procfile",
    "licence", "readme"
  ];

  const versionGroups = {};
  const missingExtFiles = [];
  const deleteIds = [];

  // GROUP FILES & CHECK RULES
  files.forEach((file) => {
    const { baseName, versionPattern } = analyzeNameLogic(file.fileName);
    const ext = path.extname(file.fileName);

    // Missing Extension - check if basename (cleaned of versions) matches known extensionless
    const cleanBaseForExt = baseName.replace(/[-_\s]/g, "").toLowerCase();

    if (!ext && !knownExtensionless.includes(cleanBaseForExt)) {
      missingExtFiles.push(file);
    }

    // Group by base name for versioning detection
    if (!versionGroups[baseName]) versionGroups[baseName] = [];
    versionGroups[baseName].push({ file, versionPattern });
  });

  if (missingExtFiles.length > 0) {
    const baseFile = selectBaseFile(missingExtFiles);
    const anomalousFiles = missingExtFiles.filter((f) => f.id !== baseFile.id);

    deleteIds.push(...anomalousFiles.map((f) => f.id));

    outputArray.push({
      baseName: "Various",
      anomalyType: "missing_extension",
      severity: "high",
      baseFile: baseFile,
      anomalousFiles: anomalousFiles,
      totalSizeToFree: anomalousFiles
        .reduce((sum, f) => sum + BigInt(f.size), BigInt(0))
        .toString(),
    });
  }

  Object.entries(versionGroups).forEach(([baseName, entries]) => {
    if (entries.length < 2) return;

    // Check for multiple different version patterns
    const uniquePatterns = [
      ...new Set(entries.map((e) => e.versionPattern).filter(Boolean)),
    ];

    if (uniquePatterns.length > 1) {
      const baseFile = selectBaseFile(entries.map((e) => e.file));
      const anomalousFiles = entries
        .map((e) => e.file)
        .filter((f) => f.id !== baseFile.id);

      deleteIds.push(...anomalousFiles.map((f) => f.id));

      outputArray.push({
        baseName: baseName,
        anomalyType: "inconsistent_versioning",
        severity: "medium",
        baseFile: baseFile,
        anomalousFiles: anomalousFiles,
        totalSizeToFree: anomalousFiles
          .reduce((sum, f) => sum + BigInt(f.size), BigInt(0))
          .toString(),
      });
    }
  });

  return deleteIds;
}

async function analyzeInefficiencies(sessionId, outputArray) {
  const files = await prisma.fileMeta.findMany({
    where: {
      scanSessionId: sessionId,
      isFolder: false,
    },
    select: {
      id: true,
      fileName: true,
      absolutePath: true,
      size: true,
      extension: true,
      fileType: true,
      createdAt: true,
      modifiedAt: true,
      accessedAt: true,
    },
  });

  if (!files.length) return [];

  const groups = {
    unused_large_files: [],
    modified_not_opened: [],
    old_archives: [],
    system_noise: [],
  };

  const now = Date.now();
  const deleteIds = [];

  files.forEach((file) => {
    const ageDays = diffDays(now, file.createdAt);
    const accessDays = file.accessedAt
      ? diffDays(now, file.accessedAt)
      : ageDays;
    const sizeMB = Number(file.size) / (1024 * 1024);
    const ext = (file.extension || "").toLowerCase();

    if (sizeMB > 500 && accessDays > 180) groups.unused_large_files.push(file);

    if (
      file.modifiedAt &&
      file.accessedAt &&
      diffDays(file.modifiedAt, file.accessedAt) > 180
    ) {
      groups.modified_not_opened.push(file);
    }

    if (
      [".zip", ".rar", ".bak", ".tmp", ".old"].includes(ext) &&
      ageDays > 180 &&
      accessDays > 180
    ) {
      groups.old_archives.push(file);
    }

    if ([".ds_store", "thumbs.db"].includes(file.fileName.toLowerCase())) {
      groups.system_noise.push(file);
    }
  });

  Object.entries(groups).forEach(([type, list]) => {
    if (list.length === 0) return;

    list.forEach((f) => deleteIds.push(f.id));

    const totalSize = list.reduce((sum, f) => sum + BigInt(f.size), BigInt(0));

    outputArray.push({
      patternType: type,
      reason: getReason(type),
      files: list,
      totalSizeToFree: totalSize.toString(),
    });
  });

  return deleteIds;
}

// ===== HELPER FUNCTIONS =====

function analyzeNameLogic(fileName) {
  const parsed = path.parse(fileName);
  let name = parsed.name;

  const versionRegexes = {
    v_prefix: /[vV]\d+/, // v1, V2
    version_word: /version[_\s]?\d+/i, // version 1, version_01
    underscore_num: /_\d+$/, // file_01
    bracket_num: /\(\d+\)$/, // file(1)
  };

  let detectedPattern = null;
  for (const [key, regex] of Object.entries(versionRegexes)) {
    if (regex.test(name)) {
      detectedPattern = key;
      break;
    }
  }

  const baseName = name
    .replace(/[vV]\d+/g, "")
    .replace(/version[_\s]?\d+/gi, "")
    .replace(/\(\d+\)/g, "")
    .replace(/[_\-]\d+$/g, "")
    .replace(/[_\-]+$/g, "")
    .trim();

  return {
    baseName,
    versionPattern: detectedPattern,
  };
}

function diffDays(a, b) {
  return Math.abs(new Date(a) - new Date(b)) / (1000 * 60 * 60 * 24);
}

function getReason(type) {
  return {
    unused_large_files: "Large files not accessed for a long time.",
    modified_not_opened: "Files updated but rarely opened.",
    old_archives: "Stale backup files.",
    system_noise: "System-generated clutter.",
  }[type];
}

export const executeQuickOptimization = async (req, res) => {
  try {
    const { sessionId, fileIds, mode = "trash" } = req.body;

    console.log(
      `[QuickOpt] Executing optimization: ${fileIds.length} files, mode: ${mode}`,
    );

    if (!sessionId || !fileIds || fileIds.length === 0) {
      return res.status(400).json({ error: "sessionId and fileIds required" });
    }

    const deleteResponse = await bulkDeleteOptimized(sessionId, fileIds, mode);

    res.json({
      success: true,
      message: `Quick optimization completed: ${fileIds.length} files deleted`,
      deleted: deleteResponse.deleted,
      freed: deleteResponse.freed,
    });
  } catch (err) {
    console.error("[QuickOpt] Execution error:", err);
    res.status(500).json({ error: err.message });
  }
};

async function bulkDeleteOptimized(sessionId, fileIds, mode) {
  const files = await prisma.fileMeta.findMany({
    where: { id: { in: fileIds }, scanSessionId: sessionId },
  });

  let totalFreed = BigInt(0);
  let deletedCount = 0;

  for (const file of files) {
    try {
      if (mode === "permanent") {
        const fs = await import("fs/promises");
        await fs
          .unlink(file.absolutePath)
          .catch((err) =>
            console.log(`[QuickOpt] File already gone: ${file.absolutePath}`),
          );
      } else {
        const trash = (await import("trash")).default;
        await trash(file.absolutePath).catch((err) =>
          console.log(`[QuickOpt] Trash failed for: ${file.absolutePath}`),
        );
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

      totalFreed += BigInt(file.size);
      deletedCount++;
    } catch (err) {
      console.error(`[QuickOpt] Failed to delete ${file.id}:`, err.message);
    }
  }

  return { deleted: deletedCount, freed: totalFreed.toString() };
}
