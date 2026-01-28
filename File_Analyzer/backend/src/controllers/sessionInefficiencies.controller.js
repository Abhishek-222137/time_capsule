import prisma from "../../prisma.js";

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

const diffDays = (a, b) => Math.abs(new Date(a) - new Date(b)) / (1000 * 60 * 60 * 24);
const isSystemPath = (path = "") => /node_modules|src|bin|lib|system|dist|build/i.test(path);
const getReason = (type) => ({
  unused_large_files: "Large files not accessed for a long time.",
  modified_not_opened: "Files updated but rarely opened.",
  misplaced_media: "Media files in system/code folders.",
  old_archives: "Stale backup files.",
  system_noise: "System-generated clutter.",
})[type];
const getPatternMeta = (type) => ({
  unused_large_files: { title: "Unused Large Files" },
  modified_not_opened: { title: "Ghost Updates" },
  misplaced_media: { title: "Misplaced Media" },
  old_archives: { title: "Stale Archives" },
  system_noise: { title: "System Clutter" },
})[type] || { title: "General Inefficiency" };

export const getInefficienciesSession = async (req, res) => {
  try {
    const { sessionId } = req.params;
    const now = Date.now();

    const files = await prisma.fileMeta.findMany({ where: { scanSessionId: sessionId, isFolder: false }, select: { id: true, fileName: true, absolutePath: true, size: true, extension: true, fileType: true, createdAt: true, modifiedAt: true, accessedAt: true } });

    if (!files.length) return res.status(200).json({ success: true, totalGroups: 0, data: [] });

    const groups = { unused_large_files: [], modified_not_opened: [], misplaced_media: [], old_archives: [], system_noise: [] };

    files.forEach((file) => {
      const ageDays = diffDays(now, file.createdAt);
      const accessDays = file.accessedAt ? diffDays(now, file.accessedAt) : ageDays;
      const sizeMB = Number(file.size) / (1024 * 1024);
      const ext = (file.extension || "").toLowerCase();

      if (sizeMB > 50 && accessDays > 180) groups.unused_large_files.push(file);

      if (file.modifiedAt && file.accessedAt && diffDays(file.modifiedAt, file.accessedAt) > 90) {
        groups.modified_not_opened.push(file);
      }

      if (["video", "image"].includes(file.fileType) && sizeMB > 100 && isSystemPath(file.absolutePath)) {
        groups.misplaced_media.push(file);
      }

      if ([".zip", ".rar", ".bak", ".tmp", ".old"].includes(ext) && ageDays > 180 && accessDays > 180) {
        groups.old_archives.push(file);
      }

      if ([".ds_store", "thumbs.db"].includes(file.fileName.toLowerCase())) {
        groups.system_noise.push(file);
      }
    });

    const data = Object.entries(groups)
      .filter(([_, list]) => list.length > 0)
      .map(([type, list]) => {
        const meta = getPatternMeta(type);
        const baseFile = selectBaseFile(list);
        const wasted = list.reduce((acc, f) => acc + Number(f.size), 0);
        return {
          id: `ineff-${type}`,
          type,
          title: meta.title,
          description: getReason(type),
          baseReference: baseFile ? { id: baseFile.id, fileName: baseFile.fileName, absolutePath: baseFile.absolutePath, size: baseFile.size?.toString(), fileType: baseFile.fileType } : null,
          fileCount: list.length,
          wastedSpace: wasted.toString(),
          files: list.map((f) => ({ ...f, size: f.size.toString() })),
        };
      });

    res.status(200).json({ success: true, totalGroups: data.length, data });
  } catch (error) {
    console.error("Inefficiency Error (session):", error);
    res.status(500).json({ success: false, message: "Internal Server Error" });
  }
};
