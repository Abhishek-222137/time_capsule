import prisma from "../../prisma.js";
import { calculatePHashSimilarity, calculateSimHashSimilarity } from "../services/duplicate.service.js";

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

export const getNearDuplicatesSession = async (req, res) => {
  try {
    console.log("inside get near duplicates");
    
    const { sessionId } = req.params;

    const targetHashes = await prisma.fileHash.findMany({
      where: { hashType: "near_field", file: { scanSessionId: sessionId, isFolder: false } },
      select: { fileMetaId: true, value: true, algorithm: true, file: { select: { id: true, fileName: true, absolutePath: true, size: true, sourceType: true, extension: true, modifiedAt: true, fileType: true, createdAt: true, accessedAt: true } } },
    });

    if (targetHashes.length < 2) return res.status(200).json({ success: true, totalNearGroups: 0, data: [] });

    const groups = [];
    for (const current of targetHashes) {
      let addedToGroup = false;
      for (const group of groups) {
        if (current.algorithm !== group.algorithm) continue;
        let similarity = 0;
        if (current.algorithm === "phash") {
          similarity = calculatePHashSimilarity(current.value, group.leaderHash);
        } else {
          similarity = calculateSimHashSimilarity(current.value, group.leaderHash);
        }
        if (similarity > 0.85) {
          group.files.push(current.file);
          group.maxSimilarity = Math.max(group.maxSimilarity, similarity);
          addedToGroup = true;
          break;
        }
      }
      if (!addedToGroup) {
        groups.push({ leaderHash: current.value, algorithm: current.algorithm, files: [current.file], type: current.file.fileType, maxSimilarity: 0 });
      }
    }

    const finalGroups = groups
      .filter((g) => g.files.length > 1)
      .map((g, index) => {
        const formattedFiles = g.files.map((f) => ({ ...f, size: f.size.toString() }));
        const baseFile = selectBaseFile(g.files);
        const baseMeta = baseFile
          ? { id: baseFile.id, fileName: baseFile.fileName, absolutePath: baseFile.absolutePath, size: baseFile.size?.toString(), fileType: baseFile.fileType }
          : { id: formattedFiles[0].id, fileName: formattedFiles[0].fileName, absolutePath: formattedFiles[0].absolutePath, size: formattedFiles[0].size, fileType: formattedFiles[0].fileType };
        const duplicates = formattedFiles.filter((f) => f.id !== baseMeta.id);
        const potentialSaving = duplicates.reduce((acc, f) => acc + BigInt(f.size), BigInt(0));

        return {
          groupId: `near_ctx_${index}_${Date.now()}`,
          groupName: `Similar ${g.algorithm === "phash" ? "Media" : "Content"}: ${baseMeta.fileName}`,
          algorithm: g.algorithm,
          contentType: g.type,
          matchPercentage: `${(g.maxSimilarity * 100).toFixed(0)}%`,
          fileCount: formattedFiles.length,
          files: formattedFiles,
          baseReference: baseMeta,
          potentialSaving: potentialSaving.toString(),
        };
      });

    finalGroups.sort((a, b) => parseInt(b.matchPercentage) - parseInt(a.matchPercentage));

    res.status(200).json({ success: true, totalNearGroups: finalGroups.length, data: finalGroups });
  } catch (error) {
    console.error("Error fetching session near duplicates:", error);
    res.status(500).json({ success: false, message: "Internal Server Error" });
  }
};
