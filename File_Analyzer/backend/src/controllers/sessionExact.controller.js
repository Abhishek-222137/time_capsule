import prisma from "../../prisma.js";

// Helper: select base file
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

export const getExactDuplicatesSession = async (req, res) => {
  try {
    const { sessionId } = req.params;

    const targetFiles = await prisma.fileMeta.findMany({
      where: { scanSessionId: sessionId, isFolder: false },
      select: {
        id: true,
        fileName: true,
        absolutePath: true,
        size: true,
        fileType: true,
        hashes: { where: { hashType: "exact" }, select: { value: true } },
      },
    });

    if (!targetFiles.length) {
      return res.status(200).json({ success: true, totalGroups: 0, data: [] });
    }

    const hashMap = {};
    targetFiles.forEach((file) => {
      const hashValue = file.hashes[0]?.value;
      if (hashValue) {
        if (!hashMap[hashValue]) hashMap[hashValue] = [];
        hashMap[hashValue].push(file);
      }
    });

    const hydratedGroups = [];
    Object.entries(hashMap).forEach(([hash, files]) => {
      if (files.length > 1) {
        const baseFile = selectBaseFile(files);
        const potentialSaving = BigInt(files[0].size) * BigInt(files.length - 1);
        hydratedGroups.push({
          groupId: `hash_${hash.substring(0, 8)}`,
          contentType: files[0].fileType,
          potentialSaving: potentialSaving.toString(),
          fileCount: files.length,
          files: files.map((f) => ({ id: f.id, fileName: f.fileName, absolutePath: f.absolutePath, size: f.size.toString(), fileType: f.fileType })),
          baseReference: baseFile
            ? { id: baseFile.id, fileName: baseFile.fileName, absolutePath: baseFile.absolutePath, size: baseFile.size?.toString(), fileType: baseFile.fileType }
            : { id: files[0].id, fileName: files[0].fileName, absolutePath: files[0].absolutePath, size: files[0].size.toString(), fileType: files[0].fileType },
        });
      }
    });

    res.status(200).json({ success: true, totalGroups: hydratedGroups.length, data: hydratedGroups });
  } catch (error) {
    console.error("Error in session exact duplicates:", error);
    res.status(500).json({ success: false, message: "Internal Server Error" });
  }
};
