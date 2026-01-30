import prisma from "../../prisma.js";

const formatFilesToTree = (files) => {
  const map = {};
  const tree = [];

  files.forEach((file) => {
    map[file.id] = { ...file, size: file.size?.toString(), children: [] };
  });

  files.forEach((file) => {
    if (file.parentId && map[file.parentId]) {
      map[file.parentId].children.push(map[file.id]);
    } else {
      tree.push(map[file.id]);
    }
  });

  return tree;
};

export const buildTree = async (req, res) => {
  try {
    const { sessionId } = req.params;
    const files = await prisma.fileMeta.findMany({
      where: { scanSessionId: sessionId },
    });

    const tree = formatFilesToTree(files);

    return res.status(200).json({
      message: "Fetched tree",
      data: tree,
      timeStamp: new Date(),
    });
  } catch (error) {
    console.error("Error in Build tree: ", error.message);
    res.status(500).json({ message: "Error building tree" });
  }
};

export const getTreeSync = async (req, res) => {
  try {
    const { sessionId } = req.params;
    const since = req.query.since;

    const sinceDate = typeof since === "string" ? new Date(since.trim()) : null;

    // if fetching for first time
    if (!sinceDate || sinceDate === "null" || sinceDate === "undefined") {
      const allFiles = await prisma.fileMeta.findMany({
        where: { scanSessionId: sessionId },
        orderBy: { absolutePath: "asc" },
      });

      const fullTree = formatFilesToTree(allFiles);

      return res.status(200).json({
        fullRefresh: true,
        tree: fullTree,
        serverTime: new Date().toISOString(),
      });
    }

    // SMART SYNC (Delta Updates)
    console.log(new Date(sinceDate));
    
    const deltas = await prisma.fileMeta.findMany({
      where: {
        scanSessionId: sessionId,
        updatedAt: {
          gt: new Date(sinceDate).toISOString(),
        },
      },
    });
    // console.log(deltas);
    const deletedRecords = await prisma.deletedRecord.findMany({
      where: {
        scanSessionId: sessionId,
        deletedAt: { gt: sinceDate.toISOString() },
      },
      select: { fileId: true }
    });
    const deletedIds = deletedRecords.map(r => r.fileId);

    return res.status(200).json({
      fullRefresh: false,
      hasUpdates: deltas.length > 0,
      deltas: deltas.map((f) => ({ ...f, size: f.size?.toString() })),
      deletedIds: deletedIds,
      serverTime: new Date().toISOString(),
    });
  } catch (error) {
    console.error("[SyncController Error]:", error);
    res.status(500).json({ message: "Internal Server Error during sync" });
  }
};

// Ye function niche se upar (Leaf to Root) size aur dates update karega
export const bubbleUpStats = async (
  sessionId,
  parentId,
  sizeDiff,
  lastModified,
) => {
  if (!parentId) return;

  const parent = await prisma.fileMeta.update({
    where: { id: parentId },
    data: {
      size: { increment: sizeDiff },
      modifiedAt: lastModified,
    },
  });
  if (parent.parentId) {
    await bubbleUpStats(sessionId, parent.parentId, sizeDiff, lastModified);
  }
};
