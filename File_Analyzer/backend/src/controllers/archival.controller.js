import path from "path";
import fs from "fs/promises";
import prisma from "../../prisma.js";
import { cleanupEverywhere } from "../services/incrementalHelper/cleanupFromGroups.js";

export const getArchivalCandidates = async (req, res) => {
  try {
    const { sessionId } = req.params;
    console.log("i am inside archieval candidates", sessionId);

    const now = Date.now();
    const oneYearAgo = new Date(now - 365 * 24 * 60 * 60 * 1000);
    const sixMonthsAgo = new Date(now - 180 * 24 * 60 * 60 * 1000);

    const allFiles = await prisma.fileMeta.findMany({
      where: { scanSessionId: sessionId, isFolder: false },
      select: {
        id: true,
        fileName: true,
        absolutePath: true,
        size: true,
        extension: true,
        accessedAt: true,
        modifiedAt: true,
        createdAt: true,
      },
    });

    const archivalCandidates = [];
    let totalSizeBigInt = BigInt(0); // Total size track karne ke liye

    allFiles.forEach((file) => {
      const ext = (file.extension || "").toLowerCase();
      const sizeMB = Number(file.size) / (1024 * 1024);
      const lastAccess = file.accessedAt || file.modifiedAt || file.createdAt;

      let reason = null;

      // 1. Cold Large Files
      if (sizeMB > 1 && lastAccess < sixMonthsAgo) {
        reason = "Cold Large File (6+ months inactive)";
      }
      // 2. Ancient Archives
      else if (
        [".zip", ".rar", ".7z", ".iso", ".tar", ".gz"].includes(ext) &&
        lastAccess < sixMonthsAgo
      ) {
        reason = "Ancient Archive (Unopened for 1+ year)";
      }
      // 3. Redundant Installers
      else if (
        [".exe", ".dmg", ".msi", ".pkg", ".deb", ".rpm"].includes(ext) &&
        lastAccess < new Date(now - 90 * 24 * 60 * 60 * 1000)
      ) {
        reason = "Redundant Installer (Likely already installed)";
      }

      if (reason) {
        totalSizeBigInt += BigInt(file.size);
        archivalCandidates.push({
          ...file,
          size: file.size.toString(), // JSON safety ke liye
          reason,
        });
      }
    });

    res.json({
      success: true,
      count: archivalCandidates.length,
      totalSizeToFree: totalSizeBigInt.toString(), // BigInt ko string mein bhejna padta hai
      data: archivalCandidates,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};
export const executeArchiving = async (req, res) => {
  const { sessionId, fileIds } = req.body;

  try {
    const [session, files] = await prisma.$transaction([
      prisma.scanSession.findUnique({ where: { id: sessionId } }),
      prisma.fileMeta.findMany({
        where: { id: { in: fileIds }, scanSessionId: sessionId },
      }),
    ]);

    if (!session || !files.length) {
      return res
        .status(404)
        .json({ message: "Session or candidates not found" });
    }

    let rootPath;
    try {
      const parsedPaths = JSON.parse(session.localRootPaths);
      rootPath = Array.isArray(parsedPaths) ? parsedPaths[0] : parsedPaths;
    } catch (e) {
      // Agar kisi wajah se JSON.parse fail ho ya data pehle se string ho
      rootPath = session.localRootPaths;
    }
    const archiveRoot = path.join(rootPath, ".archived_storage");

    // Ensure the central archive folder exists
    await fs.mkdir(archiveRoot, { recursive: true });

    let movedCount = 0;

    for (const file of files) {
      const timestamp = Date.now();
      const parsed = path.parse(file.fileName);
      // Naya file name (Conflict se bachne ke liye timestamp)
      const newFileName = `${parsed.name}_${timestamp}${parsed.ext}`;
      const destination = path.join(archiveRoot, newFileName);

      try {
        await fs.rename(file.absolutePath, destination);

        await prisma.$transaction([
          prisma.deletedRecord.create({
            data: {
              fileId: file.id,
              scanSessionId: sessionId,
            },
          }),
          prisma.fileMeta.delete({ where: { id: file.id } }),
          prisma.scanSession.update({
            where: { id: sessionId },
            data: {
              totalFiles: { decrement: 1 },
              totalSize: { decrement: file.size },
            },
          }),
        ]);
        await cleanupEverywhere(file.id);

        movedCount++;
      } catch (err) {
        console.error(
          `[ARCHIVE_ERROR] Failed for ${file.fileName}:`,
          err.message,
        );
      }
    }

    res.json({
      success: true,
      message: `${movedCount} files moved to root archive: ${archiveRoot}`,
      archivedCount: movedCount,
    });
  } catch (error) {
    console.error("Critical Archival Error:", error);
    res
      .status(500)
      .json({ success: false, message: "Archival process failed" });
  }
};
