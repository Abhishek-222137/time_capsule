import prisma from "../../prisma.js";

// get all the complete sessions
export const getCompletedSessions = async (req, res) => {
  try {
    const completedSessions = await prisma.scanSession.findMany({
      where: {
        status: {
          in: ["completed", "analyzing", "scanning"],
        },
      },
      orderBy: {
        startTime: "desc",
      },
    });

    if (!completedSessions.length) {
      return res.status(200).json({ success: true, data: [] });
    }

    // 1. Har session ke liye database se fresh counts aur size nikalo
    const formattedSessions = await Promise.all(
      completedSessions.map(async (session) => {
        // Aggregate query: Files + Folders ka total items aur sirf files ka size
        const [totalItems, sizeStats] = await Promise.all([
          prisma.fileMeta.count({
            where: { scanSessionId: session.id },
          }),
          prisma.fileMeta.aggregate({
            where: {
              scanSessionId: session.id,
              isFolder: false, // Recursive size issues se bachne ke liye
            },
            _sum: {
              size: true,
            },
          }),
        ]);

        return {
          ...session,
          // DB se aaya live data
          totalFiles: totalItems || 0, 
          totalSize: sizeStats._sum?.size ? sizeStats._sum.size.toString() : "0",

          // JSON Parsing
          localRootPaths: session.localRootPaths
            ? JSON.parse(session.localRootPaths)
            : [],
          driveRootFolderIds: session.driveRootFolderIds
            ? JSON.parse(session.driveRootFolderIds)
            : [],
        };
      })
    );

    res.status(200).json({
      success: true,
      count: formattedSessions.length,
      data: formattedSessions,
    });
  } catch (error) {
    console.error("Error fetching completed sessions:", error);
    res.status(500).json({ success: false, message: "Internal Server Error" });
  }
};

// get info of a sessions
export const getSessionDetails = async (req, res) => {
  try {
    const { sessionId } = req.params;

    // 1. Session ki basic details fetch karo
    const session = await prisma.scanSession.findUnique({
      where: { id: sessionId },
    });

    if (!session) {
      return res
        .status(404)
        .json({ success: false, message: "Session not found" });
    }

    // 2. Aggregate Queries
    // Count: Folders + Files dono ke liye (isFolder check hata diya)
    const countStats = await prisma.fileMeta.count({
      where: { scanSessionId: sessionId },
    });

    // Sum: Sirf files ka size (taaki size double na ho)
    const sizeStats = await prisma.fileMeta.aggregate({
      where: {
        scanSessionId: sessionId,
        isFolder: false, 
      },
      _sum: {
        size: true,
      },
    });

    // 3. Final Response
    res.status(200).json({
      success: true,
      data: {
        ...session,
        totalItems: countStats || 0, // Folders + Files ka total
        totalSize: sizeStats._sum?.size ? sizeStats._sum.size.toString() : "0",
      },
    });
  } catch (error) {
    console.error("Error fetching session details:", error);
    res.status(500).json({ success: false, message: "Internal Server Error" });
  }
};

//For overviews and charts
export const getScanAnalytics = async (req, res) => {
  try {
    const { sessionId } = req.params;

    // 1. Basic Stats (Total Files, Size, Duplicates)
    const session = await prisma.scanSession.findUnique({
      where: { id: sessionId },
      include: {
        _count: {
          select: { files: true, duplicateGroups: true },
        },
      },
    });
    // console.log(session);

    // 2. Pie Chart Data: File Type Distribution
    const typeDistribution = await prisma.fileMeta.groupBy({
      by: ["fileType"],
      where: {
        scanSessionId: sessionId,
        fileType: {
          not: "folder",
        },
      },
      _count: {
        id: true,
      },
      _sum: {
        size: true,
      },
    });

    // 3. Bar Chart Data: Potential Savings per Category
    // Hum Duplicate Groups se data nikalenge
    let duplicateCount = 0;
    const getExactDuplicateInsights = async (sessionId) => {
      const allFiles = await prisma.fileMeta.findMany({
        where: {
          scanSessionId: sessionId,
          isFolder: false,
          hashes: { some: { hashType: "exact" } },
        },
        select: {
          size: true,
          fileType: true,
          hashes: { select: { value: true }, where: { hashType: "exact" } },
        },
      });
      const groupsByHash = {};

      allFiles.forEach((file) => {
        const hash = file.hashes[0]?.value;
        if (!hash) return;

        if (!groupsByHash[hash]) {
          groupsByHash[hash] = {
            files: [],
            type: file.fileType, // Manlo group ka type pehli file jaisa hai
            sizePerFile: BigInt(file.size),
          };
        }
        groupsByHash[hash].files.push(file);
      });

      // 3. Category-based Aggregation: Ab har hash group ko analyze karo
      const typeStats = {};

      for (const hash in groupsByHash) {
        const group = groupsByHash[hash];
        const count = group.files.length;

        // AGAR COUNT > 1 HAI, TABHI YE DUPLICATE HAI
        if (count > 1) {
          const type = group.type;
          if (!typeStats[type]) { 
            typeStats[type] = {
              fileType: type,
              duplicateGroupsCount: 0,  
              totalSavableBytes: BigInt(0),
            };
          }

          // Is hash group ke liye logic:
          // Ek file rakhni hai, baaki (count - 1) files delete karni hain
          const duplicateCopiesCount = BigInt(count - 1);
          const savingFromThisHash = duplicateCopiesCount * group.sizePerFile;
          duplicateCount++;
          typeStats[type].duplicateGroupsCount += 1; // Ek naya duplicate set mila
          typeStats[type].totalSavableBytes += savingFromThisHash; // Is set ki bachat add karo
        }
      }

      // 4. Final Format for Frontend
      return Object.values(typeStats).map((res) => ({
        fileType: res.fileType,
        duplicateGroupsCount: res.duplicateGroupsCount,
        potentialSavingBytes: res.totalSavableBytes.toString(),
      }));
    };
    const barChart = await getExactDuplicateInsights(sessionId);

    // 4. Table Data: Top Flagged Files (Heaviest Duplicates)
    // Hum pehle groups lenge aur unke andar ki files ki detail dikhayenge
    const flaggedGroups = await prisma.duplicateGroup.findMany({
      where: { scanSessionId: sessionId },
      take: 10, // Dashboard ke liye top 10 kaafi hain
      orderBy: { potentialSaving: "desc" },
    });
    const stats = {
      totalFiles: session._count.files,
      totalSize: session.totalSize.toString(),
      duplicateCount,
      // Formatting Pie Chart
      pieChart: typeDistribution.map((item) => ({
        label: item.fileType || "Unknown",
        value: item._count.id,
        size: item._sum.size.toString(),
      })),
      // Formatting Bar Chart
      barChart,
    };

    res.status(200).json({ success: true, data: stats });
  } catch (error) {
    console.error("Analytics Error:", error);
    res.status(500).json({ success: false, message: "Internal Server Error" });
  }
};