// Helper function to select the best base file from a group
export function selectBaseFile(files) {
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
