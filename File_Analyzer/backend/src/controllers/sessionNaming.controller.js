import prisma from "../../prisma.js";
import path from "path";

function selectBaseFile(files) {
  if (!files || files.length === 0) return null;
  const sorted = [...files].sort((a, b) => {
    const modDiff = new Date(b.modifiedAt || 0) - new Date(a.modifiedAt || 0);
    if (modDiff !== 0) return modDiff;
    const depthA = (a.absolutePath || "").split("/").length;
    const depthB = (b.absolutePath || "").split("/").length;
    if (depthA !== depthB) return depthA - depthB;
    const copyPattern = /[-_\s](copy|v\d+|\(\d+\))/i;
    const aHasCopyMarker = copyPattern.test(a.fileName);
    const bHasCopyMarker = copyPattern.test(b.fileName);
    if (aHasCopyMarker !== bHasCopyMarker) return aHasCopyMarker ? 1 : -1;
    const accessDiff = new Date(b.accessedAt || 0) - new Date(a.accessedAt || 0);
    if (accessDiff !== 0) return accessDiff;
    return new Date(a.createdAt) - new Date(b.createdAt);
  });
  return sorted[0];
}

const analyzeNameLogic = (fileName) => {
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

export const getNamingAnomaliesSession = async (req, res) => {
  try {
    const { sessionId } = req.params;

    const files = await prisma.fileMeta.findMany({ where: { scanSessionId: sessionId, isFolder: false }, orderBy: { createdAt: "asc" } });

    if (!files.length) return res.status(200).json({ success: true, totalAnomalies: 0, data: [] });

    const versionGroups = {};
    const missingExtFiles = [];
    const finalAnomalies = [];

    for (const file of files) {
      const { baseName, versionPattern } = analyzeNameLogic(file.fileName);
      const ext = path.extname(file.fileName);
      const knownExtensionless = ["dockerfile", "makefile", "jenkinsfile", ".env", ".gitignore", "procfile", "licence", "readme"];
      const isDriveNative = file.sourceType === "gdrive" && file.mimeType?.startsWith("application/vnd.google-apps");
      const cleanBaseForExt = baseName.replace(/[-_\s]/g, "").toLowerCase();
      if (!ext && !knownExtensionless.includes(cleanBaseForExt) && !isDriveNative) {
        missingExtFiles.push({ ...file, size: file.size.toString() });
      }
      if (!versionGroups[baseName]) versionGroups[baseName] = [];
      versionGroups[baseName].push({ file, versionPattern });
    }

    if (missingExtFiles.length > 0) {
      const baseFile = selectBaseFile(missingExtFiles);
      finalAnomalies.push({
        id: "missing-ext-group",
        title: missingExtFiles.length === 1 ? `File "${baseFile.fileName}" is missing an extension` : "Multiple files are missing extensions",
        baseName: missingExtFiles.length === 1 ? baseFile.fileName : "Various",
        type: "missing_extension",
        severity: "high",
        suggestedPattern: "filename.<extension>",
        fileCount: missingExtFiles.length,
        baseReference: baseFile ? { id: baseFile.id, fileName: baseFile.fileName, absolutePath: baseFile.absolutePath, size: baseFile.size?.toString(), fileType: baseFile.fileType } : null,
        files: missingExtFiles,
      });
    }

    for (const [baseName, entries] of Object.entries(versionGroups)) {
      if (entries.length < 2) continue;
      const uniquePatterns = [...new Set(entries.map((e) => e.versionPattern).filter(Boolean))];
      if (uniquePatterns.length > 1) {
        const baseFile = selectBaseFile(entries.map((e) => e.file));
        finalAnomalies.push({
          id: `inconsistent-v-${baseName}-${Date.now()}`,
          title: `Inconsistent Versioning detected for "${baseName}"`,
          baseName: baseFile?.fileName || baseName,
          type: "inconsistent_versioning",
          severity: "medium",
          suggestedPattern: `${baseName}_vX`,
          fileCount: entries.length,
          baseReference: baseFile ? { id: baseFile.id, fileName: baseFile.fileName, absolutePath: baseFile.absolutePath, size: baseFile.size?.toString(), fileType: baseFile.fileType } : null,
          files: entries.map((e) => ({ ...e.file, size: e.file.size.toString() })),
        });
      }
    }

    res.status(200).json({ success: true, totalAnomalies: finalAnomalies.length, data: finalAnomalies });
  } catch (error) {
    console.error("Error fetching naming anomalies session:", error);
    res.status(500).json({ success: false, message: "Internal Server Error" });
  }
};
