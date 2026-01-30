import fs from "fs/promises";
import path from "path";
import prisma from "../../prisma.js";
// import { emitToSession } from "../websocket/ws.server.js";
import { shouldIgnorePath } from "../utils/ignore.util.js";
import { opendir, stat } from "fs/promises";

export const startLocalScan = async (sessionId, rootPaths) => {
  let filesScanned = 0;
  let globalTotalSize = BigInt(0);

  const saveEntry = async (data) => {
    return await prisma.fileMeta.upsert({
      where: {
        absolutePath_scanSessionId: {
          absolutePath: data.absolutePath,
          scanSessionId: sessionId,
        },
      },
      update: {
        size: data.size,
        createdAt: data.createdAt,
        accessedAt: data.accessedAt,
        parentId: data.parentId,
      },
      create: data,
    });
  };

  const walk = async (currentPath, parentUuid = null) => {
    const isIgnored = shouldIgnorePath(currentPath);
    const fileName = path.basename(currentPath);

    let folderSize = BigInt(0);
    let minCreated = new Date();
    let maxAccessed = new Date(0);

    let dir;
    try {
      // --- PERMISSION CHECK 1: Stat access ---
      let folderStats;
      try {
        folderStats = await stat(currentPath);
      } catch (statErr) {
        console.warn(`[PERMISSION_DENIED] Cannot stat ${currentPath}: ${statErr.message}`);
        return { size: BigInt(0), minCreated: new Date(), maxAccessed: new Date(0) };
      }

      minCreated = folderStats.birthtime;
      maxAccessed = folderStats.atime;

      // --- PERMISSION CHECK 2: Directory Open access ---
      try {
        dir = await opendir(currentPath);
      } catch (openErr) {
        console.warn(`[ACCESS_ERROR] Skipping Directory ${fileName} (No Permission): ${openErr.message}`);
        return { size: BigInt(0), minCreated, maxAccessed };
      }

      const currentFolder = await saveEntry({
        scanSessionId: sessionId,
        sourceType: "local",
        absolutePath: currentPath,
        fileType: "folder",
        fileName: path.basename(currentPath),
        size: BigInt(0),
        isFolder: true,
        parentId: parentUuid,
        createdAt: folderStats.birthtime,
        modifiedAt: folderStats.mtime,
        isIgnored: isIgnored,
        accessedAt: folderStats.atime,
        hidden: path.basename(currentPath).startsWith("."),
      });

      if (isIgnored) {
        console.log(`[VISIBLE_IGNORE] Folder ${fileName} is visible but contents are skipped.`);
        await dir.close();
        return { size: BigInt(0), minCreated, maxAccessed };
      }

      const currentFolderId = currentFolder.id;
      const batchPromises = [];

      // --- PERMISSION CHECK 3: Iteration safety ---
      try {
        for await (const entry of dir) {
          const fullPath = path.join(currentPath, entry.name);

          try {
            const stats = await stat(fullPath);

            if (entry.isDirectory()) {
              const subtreeData = await walk(fullPath, currentFolderId);
              filesScanned++;
              folderSize += subtreeData.size;
              if (subtreeData.minCreated < minCreated) minCreated = subtreeData.minCreated;
              if (subtreeData.maxAccessed > maxAccessed) maxAccessed = subtreeData.maxAccessed;
            } else {
              filesScanned++;
              const fileSize = BigInt(stats.size);
              folderSize += fileSize;
              globalTotalSize += fileSize;

              if (stats.birthtime < minCreated) minCreated = stats.birthtime;
              if (stats.atime > maxAccessed) maxAccessed = stats.atime;

              batchPromises.push(
                saveEntry({
                  scanSessionId: sessionId,
                  sourceType: "local",
                  absolutePath: fullPath,
                  fileName: entry.name,
                  extension: path.extname(entry.name),
                  size: fileSize,
                  isFolder: false,
                  parentId: currentFolderId,
                  createdAt: stats.birthtime,
                  modifiedAt: stats.mtime,
                  accessedAt: stats.atime,
                  fileType: determineFileType(entry.name),
                  hidden: entry.name.startsWith("."),
                }),
              );

              if (batchPromises.length >= 50) {
                await Promise.all(batchPromises);
                batchPromises.length = 0;
                console.log(`[SCAN_SUCCESS] Processed ${filesScanned} files...`);
              }
            }
          } catch (fileErr) {
            // EPERM or EACCES error specifically for a single file inside the loop
            console.error(`[FILE_ACCESS_DENIED] Skipping ${fullPath}: ${fileErr.message}`);
          }
        }
      } catch (iterErr) {
        console.error(`[ITERATION_ERROR] Failed during directory reading ${currentPath}: ${iterErr.message}`);
      }

      if (batchPromises.length > 0) await Promise.all(batchPromises);

      await prisma.fileMeta.update({
        where: { id: currentFolderId },
        data: {
          size: folderSize,
          createdAt: minCreated,
          accessedAt: maxAccessed,
        },
      });

      return { size: folderSize, minCreated, maxAccessed };
    } catch (err) {
      console.error(`[DIR_ERROR] Cannot access ${currentPath}:`, err.message);
      return { size: BigInt(0), minCreated, maxAccessed };
    } finally {
      if (dir) {
        try {
          await dir.close();
        } catch (e) {
          // Silent catch on close
        }
      }
    }
  };

  // --- MAIN EXECUTION ---
  console.log(`[SCAN_START] Session: ${sessionId} | Roots: ${rootPaths.join(", ")}`);

  for (const root of rootPaths) {
    await walk(root, null);
  }

  await prisma.scanSession.update({
    where: { id: sessionId },
    data: {
      status: "analyzing",
      totalFiles: filesScanned + 1,
      totalSize: globalTotalSize,
    },
  });

  console.log(`[SCAN_COMPLETE] Total Files: ${filesScanned} | Size: ${globalTotalSize.toString()} bytes`);
};

export const determineFileType = (filename) => {
  const ext = path.extname(filename).toLowerCase();

  const map = {
    image: [".jpg", ".jpeg", ".png", ".gif", ".webp", ".svg", ".bmp", ".ico"],
    video: [".mp4", ".mkv", ".mov", ".avi", ".wmv", ".flv", ".webm"],
    audio: [".mp3", ".wav", ".ogg", ".m4a", ".flac", ".aac"],
    archive: [".zip", ".rar", ".7z", ".tar", ".gz", ".bz2"],
    spreadsheet: [".xlsx", ".xls", ".csv", ".ods"],
    presentation: [".pptx", ".ppt", ".key"],
    document: [".pdf", ".doc", ".docx", ".txt", ".rtf", ".odt", ".epub"],
    code: [
      ".js",
      ".py",
      ".cpp",
      ".c",
      ".h",
      ".cs",
      ".java",
      ".php",
      ".rb",
      ".html",
      ".json",
      ".css",
      ".jsx",
      ".ts",
      ".tsx",
      ".sh",
      ".sql",
      ".yaml",
      ".md",
    ],
    executable: [".exe", ".msi", ".bin", ".sh", ".app", ".dmg"], // Dhyan se use karein (Security)
  };

  for (const [type, exts] of Object.entries(map)) {
    if (exts.includes(ext)) return type;
  }

  return "other";
};

function checkIfOsGenerated(name) {
  const systemFiles = [
    "desktop.ini",
    "thumbs.db",
    ".ds_store",
    "ntuser.dat",
    "thumbs.db",
  ];
  return systemFiles.includes(name.toLowerCase());
}
