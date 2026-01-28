import prisma from "../../prisma.js";

export const getExactDuplicates = async (req, res) => {
  try {
    const { sessionId } = req.params;
    console.log("inside getExactDuplicates controller", sessionId);

    // 1. Fetch all exact duplicate groups for this session
    const groups = await prisma.duplicateGroup.findMany({
      where: {
        scanSessionId: sessionId,
        duplicateType: "exact",
      },
    });
    // console.log(groups);

    if (!groups.length) {
      return res.status(200).json({ success: true, data: {} });
    }

    // 2. Hydrate Groups: IDs ko actual FileMeta records mein convert karo
    const hydratedGroups = await Promise.all(
      groups.map(async (group) => {
        const fileIds = JSON.parse(group.fileIds);

        const files = await prisma.fileMeta.findMany({
          where: { id: { in: fileIds } },
          select: {
            id: true,
            fileName: true,
            absolutePath: true,
            size: true,
            sourceType: true,
            extension: true,
            modifiedAt: true,
          },
        });

        // Backend transformation: BigInt ko string mein convert karna zaroori hai (JSON support)
        const formattedFiles = files.map((f) => ({
          ...f,
          size: f.size.toString(),
        }));
        const recommendedFile = formattedFiles.find(
          (f) => f.id === group.recommendedKeepFileId,
        );
        const baseReference =
          recommendedFile?.fileName || formattedFiles[0]?.fileName || "Unknown";

        return {
          groupId: group.id,
          contentType: group.contentType,
          potentialSaving: group.potentialSaving.toString(),
          crossSource: group.crossSource,
          files: formattedFiles,
          baseReference
        };
      }),
    );

    const finalData = hydratedGroups.reduce((acc, group) => {
      const key = group.baseReference;
      if (!acc[key]) acc[key] = [];
      acc[key].push(group);
      return acc;
    }, {});

    res.status(200).json({
      success: true,
      totalGroups: hydratedGroups.length,
      data: finalData,
    });
  } catch (error) {
    console.error("Error fetching duplicates:", error);
    res.status(500).json({ success: false, message: "Internal Server Error" });
  }
};

export const getNearDuplicates = async (req, res) => {
  try {
    const { sessionId } = req.params;

    const groups = await prisma.duplicateGroup.findMany({
      where: {
        scanSessionId: sessionId,
        duplicateType: "near",
      },
      orderBy: {
        similarityScore: "desc", // Sabse zyada match upar dikhao
      },
    });

    if (!groups.length) {
      return res.status(200).json({ success: true, data: [] });
    }

    // 2. Hydrate each group with full file metadata
    const hydratedGroups = await Promise.all(
      groups.map(async (group) => {
        const fileIds = JSON.parse(group.fileIds);

        const files = await prisma.fileMeta.findMany({
          where: { id: { in: fileIds } },
          select: {
            id: true,
            fileName: true,
            absolutePath: true,
            size: true,
            sourceType: true,
            extension: true,
            modifiedAt: true,
            fileType: true,
          },
        });

        const formattedFiles = files.map((f) => ({
          ...f,
          size: f.size.toString(),
        }));

        // 3. Score ko Percentage mein convert karo (e.g., 0.95 -> 95%)
        const matchPercentage = group.similarityScore
          ? (group.similarityScore * 100).toFixed(0)
          : "85"; // Default threshold
        const groupDisplayName =
          files.length > 0 ? files[0].fileName : "Unknown Group";
        return {
          groupId: group.id,
          groupName: `Similar to: ${groupDisplayName}`,
          contentType: group.contentType,
          matchPercentage: `${matchPercentage}%`,
          fileCount: formattedFiles.length,
          files: formattedFiles,
        };
      }),
    );

    res.status(200).json({
      success: true,
      totalNearGroups: hydratedGroups.length,
      data: hydratedGroups,
    });
  } catch (error) {
    console.error("Error fetching near duplicates:", error);
    res.status(500).json({ success: false, message: "Internal Server Error" });
  }
};

// Anomaly
export const getNamingAnomalies = async (req, res) => {
  try {
    const { sessionId } = req.params;

    const anomalies = await prisma.namingAnomaly.findMany({
      where: { scanSessionId: sessionId },
      orderBy: { severity: "desc" },
    });

    if (!anomalies.length) {
      return res.status(200).json({ success: true, data: [] });
    }

    const hydratedAnomalies = await Promise.all(
      anomalies.map(async (anomaly) => {
        // --- SAFE PARSING ---
        let fileIds = [];
        try {
          fileIds =
            typeof anomaly.fileIds === "string"
              ? JSON.parse(anomaly.fileIds)
              : anomaly.fileIds;
        } catch (e) {
          console.error(`Invalid JSON for anomaly ${anomaly.id}`);
          return null; // Is row ko skip karenge
        }

        // --- PRISMA SAFETY CHECK ---
        // Agar fileIds array nahi hai ya length 0 hai, toh query mat chalao
        if (!Array.isArray(fileIds) || fileIds.length === 0) {
          return null;
        }

        const files = await prisma.fileMeta.findMany({
          where: { id: { in: fileIds } },
          select: {
            id: true,
            fileName: true,
            absolutePath: true,
            size: true,
            extension: true,
            fileType: true,
            sourceType: true,
          },
        });

        const displayTitle = formatAnomalyTitle(
          anomaly.anomalyType,
          anomaly.baseName,
        );

        return {
          id: anomaly.id,
          title: displayTitle,
          baseName: anomaly.baseName,
          type: anomaly.anomalyType,
          severity: anomaly.severity,
          suggestedPattern: anomaly.suggestedPattern,
          fileCount: files.length,
          files: files.map((f) => ({
            ...f,
            size: f.size ? f.size.toString() : "0", // BigInt safety
          })),
        };
      }),
    );

    // --- CLEANING THE ARRAY ---
    // Null values (skipped rows) ko filter out kar do
    const finalData = hydratedAnomalies.filter((item) => item !== null);

    res.status(200).json({
      success: true,
      totalAnomalies: finalData.length,
      data: finalData,
    });
  } catch (error) {
    console.error("Error fetching naming anomalies:", error);
    res.status(500).json({ success: false, message: error.message });
  }
};

const formatAnomalyTitle = (type, baseName) => {
  const titles = {
    inconsistent_versioning: `Mixed naming styles for "${baseName}"`,
    redundant_copies: `Multiple copies of "${baseName}" detected`,
    missing_extension: `File "${baseName}" is missing an extension`,
    system_noise: `System clutter related to "${baseName}"`,
  };
  return titles[type] || `Naming issue in ${baseName}`;
};

//Inefficiency
export const getInefficiencies = async (req, res) => {
  try {
    const { sessionId } = req.params;

    const groups = await prisma.inefficiencyGroup.findMany({
      where: { scanSessionId: sessionId },
    });

    if (!groups.length) {
      return res.status(200).json({ success: true, data: [] });
    }

    const hydratedGroups = await Promise.all(
      groups.map(async (group) => {
        const fileIds = JSON.parse(group.fileIds);

        const files = await prisma.fileMeta.findMany({
          where: { id: { in: fileIds } },
          select: {
            id: true,
            fileName: true,
            absolutePath: true,
            size: true,
            fileType: true,
            accessedAt: true,
            createdAt: true,
          },
        });

        const totalSizeByte = files.reduce((acc, f) => acc + Number(f.size), 0);

        // Human-friendly labels for different pattern types
        const displayInfo = getPatternMeta(group.patternType);

        return {
          id: group.id,
          type: group.patternType,
          title: displayInfo.title,
          description: group.reason,
          fileCount: files.length,
          wastedSpace: totalSizeByte.toString(), // Bytes mein, frontend ise KB/MB/GB bana lega
          files: files.map((f) => ({
            ...f,
            size: f.size.toString(),
          })),
        };
      }),
    );

    res.status(200).json({
      success: true,
      totalGroups: hydratedGroups.length,
      data: hydratedGroups,
    });
  } catch (error) {
    console.error("Error fetching inefficiencies:", error);
    res.status(500).json({ success: false, message: "Internal Server Error" });
  }
};

const getPatternMeta = (type) => {
  const meta = {
    unused_large_files: { title: "Gigantic & Forgotten" },
    modified_not_opened: { title: "Ghost Updates" },
    misplaced_media: { title: "Media in Wrong Place" },
    old_archives: { title: "Stale Archives" },
    system_noise: { title: "System Clutter" },
  };
  return meta[type] || { title: "Storage Inefficiency" };
};
