import prisma from "../../prisma.js";
import path from "path";

export const detectNamingAnomalies = async (sessionId, files) => {
  const knownExtensionless = [
    "dockerfile",
    "makefile",
    "jenkinsfile",
    ".env",
    ".gitignore",
    "procfile",
  ];

  const versionGroups = {}; // baseName → [{ file, versionPattern }]
  const missingExtFiles = [];

  let cursor = null;
  const batchSize = 1000;

  console.log(
    `[ANALYSIS: NAMING ANOMALIES] Starting for session: ${sessionId}`,
  );

  while (true) {
    // 1. Cursor based fetch (No more files array in controller)
    const filesBatch = await prisma.fileMeta.findMany({
      take: batchSize,
      skip: cursor ? 1 : 0,
      cursor: cursor ? { id: cursor } : undefined,
      where: { scanSessionId: sessionId, isFolder: false ,isIgnored: false,},
      orderBy: { id: "asc" },
    });

    if (filesBatch.length === 0) break;

    // 2. Process Batch & Fill Global Tracker
    for (const file of filesBatch) {
      try {
        const { baseName, versionPattern } = analyzeNameLogic(file.fileName);

        // Check Rule 1: Missing Extension
        const isDriveNative =
          file.sourceType === "gdrive" &&
          file.mimeType?.startsWith("application/vnd.google-apps");

        if (
          !file.extension &&
          !knownExtensionless.includes(file.fileName.toLowerCase()) &&
          !isDriveNative
        ) {
          missingExtFiles.push(file.id);
        }

        // Check Rule 2: Versioning Tracking
        if (!versionGroups[baseName]) versionGroups[baseName] = [];

        versionGroups[baseName].push({ file, versionPattern });
      } catch (err) {
        console.error(
          `[SKIP] Error analyzing name for file ${file.id}:`,
          err.message,
        );
      }
    }

    cursor = filesBatch[filesBatch.length - 1].id;
  }

  // 2. MISSING EXTENSION ANOMALY
  if (missingExtFiles.length > 0) {
    const existing = await prisma.namingAnomaly.findFirst({
      where: {
        scanSessionId: sessionId,
        anomalyType: "missing_extension",
      },
    });

    if (existing) {
      let currentIds = JSON.parse(existing.fileIds || "[]");
      currentIds = [...new Set([...currentIds, ...missingExtFiles])];
      await prisma.namingAnomaly.update({
        where: { id: existing.id },
        data: { fileIds: JSON.stringify(currentIds) },
      });
    } else {
      await createAnomaly({
        sessionId,
        baseName: "multiple",
        anomalyType: "missing_extension",
        severity: "high",
        fileIds: missingExtFiles,
        suggestedPattern: "filename.<extension>",
      });
    }
  }

  // 3. INCONSISTENT VERSIONING ANOMALY
  for (const [baseName, entries] of Object.entries(versionGroups)) {
    if (entries.length < 2) continue;

    const uniquePatterns = [
      ...new Set(entries.map((e) => e.versionPattern).filter(Boolean)),
    ];

    // Only if multiple different version patterns exist
    if (uniquePatterns.length > 1) {
      const fileIds = entries.map((e) => e.file.id);

      const existing = await prisma.namingAnomaly.findFirst({
        where: {
          scanSessionId: sessionId,
          baseName: baseName,
          anomalyType: "inconsistent_versioning",
        },
      });

      if (existing) {
        let currentIds = JSON.parse(existing.fileIds || "[]");
        currentIds = [...new Set([...currentIds, ...fileIds])];
        await prisma.namingAnomaly.update({
          where: { id: existing.id },
          data: { fileIds: JSON.stringify(currentIds) },
        });
      } else {
        await createAnomaly({
          sessionId,
          baseName,
          anomalyType: "inconsistent_versioning",
          severity: "medium",
          fileIds,
          suggestedPattern: `${baseName}_vX`,
        });
      }
    }
  }
};

export const analyzeNameLogic = (fileName) => {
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

  return { baseName, versionPattern: detectedPattern };
};

const createAnomaly = async ({
  sessionId,
  baseName,
  anomalyType,
  severity,
  fileIds,
  suggestedPattern,
}) => {
  await prisma.namingAnomaly.create({
    data: {
      scanSessionId: sessionId,
      baseName,
      anomalyType,
      severity,
      fileIds: JSON.stringify(fileIds),
      suggestedPattern,
    },
  });
};
