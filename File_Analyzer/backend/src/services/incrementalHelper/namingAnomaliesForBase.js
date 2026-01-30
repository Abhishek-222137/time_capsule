import prisma from "../../../prisma.js";
import { analyzeNameLogic } from "../anomaly.service.js";

export const detectNamingAnomaliesForBase = async (sessionId, fileName, fileId) => {
  try {
    const knownExtensionless = [
      "dockerfile", "makefile", "jenkinsfile", ".env", ".gitignore", "procfile",
    ];

    // 1. Fetch File Details (Performance optimize: sirf zaruri fields uthao)
    const file = await prisma.fileMeta.findUnique({
      where: { id: fileId },
      select: { extension: true, sourceType: true, mimeType: true },
    });

    if (!file) return;

    // --- RULE 1: MISSING EXTENSION ---
    const isDriveNative = file.sourceType === "gdrive" && 
                         file.mimeType?.startsWith("application/vnd.google-apps");
    
    const isKnownNoExt = knownExtensionless.includes(fileName.toLowerCase());

    if (!file.extension && !isKnownNoExt && !isDriveNative) {
      const existingMissingExt = await prisma.namingAnomaly.findFirst({
        where: { scanSessionId: sessionId, anomalyType: "missing_extension" },
      });

      if (existingMissingExt) {
        let currentIds = JSON.parse(existingMissingExt.fileIds || "[]");
        if (!currentIds.includes(fileId)) {
          currentIds.push(fileId);
          await prisma.namingAnomaly.update({
            where: { id: existingMissingExt.id },
            data: { fileIds: JSON.stringify(currentIds) },
          });
        }
      } else {
        await prisma.namingAnomaly.create({
          data: {
            scanSessionId: sessionId,
            baseName: "multiple",
            anomalyType: "missing_extension",
            severity: "high",
            fileIds: JSON.stringify([fileId]),
            suggestedPattern: "filename.<extension>",
          },
        });
      }
      console.log(`[NAMING_ANOMALY] Missing extension detected for: ${fileName}`);
    }

    // --- RULE 2: INCONSISTENT VERSIONING ---
    const { baseName, versionPattern } = analyzeNameLogic(fileName);
    if (!baseName) return;

    // Sirf un files ko dhoondo jinka baseName same ho (SQL optimization)
    // Hum LIKE query use kar rahe hain baseName ke matching files dhoondhne ke liye
    const relatedFiles = await prisma.fileMeta.findMany({
      where: {
        scanSessionId: sessionId,
        fileName: { contains: baseName },
        isFolder: false
      },
      select: { id: true, fileName: true }
    });

    // Filter files with exact same baseName logic
    const sameBaseGroup = relatedFiles.filter(f => {
      const { baseName: fBase } = analyzeNameLogic(f.fileName);
      return fBase === baseName;
    });

    if (sameBaseGroup.length >= 2) {
      const uniquePatterns = new Set();
      const allFileIds = [];

      sameBaseGroup.forEach(f => {
        const { versionPattern: vPat } = analyzeNameLogic(f.fileName);
        if (vPat) uniquePatterns.add(vPat);
        allFileIds.push(f.id);
      });

      // Agar patterns 1 se zyada hain (e.g., file_v1.js aur file_final.js)
      if (uniquePatterns.size > 1) {
        const existingVersionAnomaly = await prisma.namingAnomaly.findFirst({
          where: {
            scanSessionId: sessionId,
            baseName: baseName,
            anomalyType: "inconsistent_versioning",
          },
        });

        if (existingVersionAnomaly) {
          let currentIds = JSON.parse(existingVersionAnomaly.fileIds || "[]");
          // Merge unique IDs
          const mergedIds = [...new Set([...currentIds, ...allFileIds])];
          
          await prisma.namingAnomaly.update({
            where: { id: existingVersionAnomaly.id },
            data: { fileIds: JSON.stringify(mergedIds) },
          });
        } else {
          await prisma.namingAnomaly.create({
            data: {
              scanSessionId: sessionId,
              baseName: baseName,
              anomalyType: "inconsistent_versioning",
              severity: "medium",
              fileIds: JSON.stringify(allFileIds),
              suggestedPattern: `${baseName}_vX`,
            },
          });
        }
        console.log(`[NAMING_ANOMALY] Inconsistent versioning for base: ${baseName}`);
      }
    }

  } catch (error) {
    console.error(`[ERROR][NAMING_ANOMALY] ${fileName}:`, error.message);
  }
};