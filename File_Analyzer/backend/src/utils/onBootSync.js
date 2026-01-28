import fs from "fs/promises";
import { stat, opendir } from "node:fs/promises";
import path from "path";
import prisma from "../../prisma.js";
import { shouldIgnorePath } from "./ignore.util.js";
import { isSimHashable } from "../services/duplicate.service.js";
import {
  generateSHA256,
  generatePHash,
  generateFileSimHash,
} from "../utils/hasher.js";
import { cleanupEverywhere } from "../services/incrementalHelper/cleanupFromGroups.js";
import { determineFileType } from "../services/localScanner.service.js";

export const initializeSystemSync = async () => {
  try {
    console.log("[BootManager] Starting Global Session Sync...");

    const sessions = await prisma.scanSession.findMany({
      where: {
        status: "completed",
      },
      select: { id: true },
    });

    if (sessions.length === 0) {
      console.log("[BootManager] No sessions found to sync.");
      return;
    }

    console.log(
      `[BootManager] Found ${sessions.length} sessions. Starting parallel sync...`,
    );

    const syncPromises = sessions.map(async (session) => {
      try {
        await syncOnBoot(session.id);
      } catch (err) {
        console.error(
          `[BootManager] Individual Sync Failed for ${session.id}:`,
          err,
        );
        throw err; // Ye 'rejected' status mein jayega Promise.allSettled ke liye
      }
    });
    const results = await Promise.allSettled(syncPromises);

    const successful = results.filter((r) => r.status === "fulfilled").length;
    const failed = results.filter((r) => r.status === "rejected").length;

    console.log(
      `[BootManager] Sync Completed. Success: ${successful}, Failed: ${failed}`,
    );
  } catch (error) {
    console.error("[BootManager] Global Sync Unexpected Error:", error);
  }
};
export const walk = async (sessionId, currentPath, parentUuid = null) => {
  const isIgnored = shouldIgnorePath(currentPath);
  const fileName = path.basename(currentPath);

  // LOG 1: Start of Directory Scan
  console.log(`[WALK:START] 📂 Folder: ${fileName} | Path: ${currentPath}`);

  let folderSize = BigInt(0);
  let folderFilesCount = 0;
  let totalItems = 0;
  let minCreated = new Date();
  let maxAccessed = new Date(0);

  let dir;
  try {
    const folderStats = await fs.stat(currentPath);
    minCreated = folderStats.birthtime;
    maxAccessed = folderStats.atime;

    // Save/Upsert Folder in DB
    const currentFolder = await saveEntry({
      scanSessionId: sessionId,
      sourceType: "local",
      absolutePath: currentPath,
      fileType: "folder",
      fileName: fileName,
      size: BigInt(0),
      isFolder: true,
      parentId: parentUuid,
      isIgnored: isIgnored,
      createdAt: folderStats.birthtime,
      modifiedAt: folderStats.mtime,
      accessedAt: folderStats.atime,
      hidden: fileName.startsWith("."),
    });

    if (!currentFolder || !currentFolder.id) {
      console.error(`[WALK_ERROR] Failed to get ID for: ${currentPath}`);
      return { size: BigInt(0), count: 0, filesCount: 0 };
    }

    const currentFolderId = currentFolder.id;
    console.log(`[WALK:DB_READY] Folder ID assigned: ${currentFolderId}`);

    if (isIgnored) {
      console.log(`[WALK:SKIP] 🚫 Ignored folder contents: ${fileName}`);
      return {
        size: BigInt(0),
        count: 1,
        filesCount: 0,
        minCreated,
        maxAccessed,
      };
    }

    // Open Directory Stream
    dir = await fs.opendir(currentPath);
    const batchPromises = [];

    // --- LOOP START ---
    for await (const entry of dir) {
      const fullPath = path.join(currentPath, entry.name);

      try {
        const stats = await fs.stat(fullPath);

        if (entry.isDirectory()) {
          console.log(`[WALK:RECURSE] ⏬ Entering sub-folder: ${entry.name}`);
          const subtreeData = await walk(sessionId, fullPath, currentFolderId);

          folderSize += subtreeData.size;
          folderFilesCount += subtreeData.filesCount;
          totalItems += subtreeData.count;

          if (subtreeData.minCreated < minCreated)
            minCreated = subtreeData.minCreated;
          if (subtreeData.maxAccessed > maxAccessed)
            maxAccessed = subtreeData.maxAccessed;
        } else {
          // File Processing
          console.log(
            `[WALK:FILE] 📄 Found: ${entry.name} (${stats.size} bytes)`,
          );
          const fileSize = BigInt(stats.size);
          folderSize += fileSize;
          folderFilesCount += 1;
          totalItems += 1;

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
              isIgnored: false,
            }),
          );

          if (batchPromises.length >= 50) {
            console.log(
              `[WALK:DB_FLUSH] Syncing batch of 50 files for ${fileName}...`,
            );
            await Promise.all(batchPromises);
            batchPromises.length = 0;
          }
        }
      } catch (err) {
        console.error(
          `[WALK:ITEM_ERROR] Failed item ${fullPath}: ${err.message}`,
        );
      }
      // finally block yahan se hata diya gaya hai taaki loop chalta rahe
    }
    // --- LOOP END ---

    if (batchPromises.length > 0) {
      console.log(
        `[WALK:DB_FLUSH] Final batch for ${fileName}: ${batchPromises.length} files`,
      );
      await Promise.all(batchPromises);
    }

    // Final Update for Folder Metadata
    await prisma.fileMeta.update({
      where: { id: currentFolderId },
      data: {
        size: folderSize,
        createdAt: minCreated,
        accessedAt: maxAccessed,
      },
    });

    console.log(
      `[WALK:COMPLETE] ✅ ${fileName} summarized: ${totalItems} items, ${folderSize} bytes`,
    );

    return {
      size: folderSize,
      count: totalItems + 1,
      filesCount: folderFilesCount,
      minCreated,
      maxAccessed,
    };
  } catch (err) {
    console.error(
      `[WALK:FATAL] ❌ Failed to access dir ${currentPath}:`,
      err.message,
    );
    return {
      size: BigInt(0),
      count: 0,
      filesCount: 0,
      minCreated,
      maxAccessed,
    };
  } finally {
    // ASLI JADU: Loop khatam hone ke baad handle close karo
    if (dir) {
      try {
        await dir.close();
        console.log(`[WALK:HANDLE_CLOSE] Closed handle for: ${fileName}`);
      } catch (e) {
        // Already closed
      }
    }
  }
};

export const saveEntry = async (data) => {
  const itemLabel = data.isFolder ? "📁 FOLDER" : "📄 FILE";

  try {
    // 1. Database Entry Log
    console.log(`[DB:SAVE]Processing ${itemLabel}: ${data.fileName}`);

    const entry = await prisma.fileMeta.upsert({
      where: {
        absolutePath_scanSessionId: {
          absolutePath: data.absolutePath,
          scanSessionId: data.scanSessionId,
        },
      },
      update: {
        size: data.size,
        modifiedAt: data.modifiedAt,
        accessedAt: data.accessedAt,
        parentId: data.parentId,
      },
      create: data,
    });

    console.log(`[DB:SUCCESS]${itemLabel} ID: ${entry.id}`);

    // --- HASHING LOGIC (Only for Files) ---
    if (!data.isFolder) {
      try {
        // 2. Exact Hash Log
        console.log(`   [HASH:SHA256] Generating for: ${data.fileName}`);
        const sha256Value = await generateSHA256(data.absolutePath);

        await prisma.fileHash.upsert({
          where: {
            fileMetaId_hashType: {
              fileMetaId: entry.id,
              hashType: "exact",
            },
          },
          update: { value: sha256Value, algorithm: "sha256" },
          create: {
            fileMetaId: entry.id,
            sourceType: data.sourceType,
            hashType: "exact",
            algorithm: "sha256",
            value: sha256Value,
          },
        });
        console.log(` [HASH:SHA256] Success`);

        // --- 3. NEAR FIELD HASH LOGS ---
        let nearHashValue = null;
        let nearAlgorithm = "";

        if (["image", "video"].includes(data.fileType)) {
          console.log(
            `   [HASH:NEAR] Generating pHash (${data.fileType}): ${data.fileName}`,
          );
          nearHashValue = await generatePHash(data.absolutePath, data.fileType);
          nearAlgorithm = "phash";
        } else if (isSimHashable(data.extension)) {
          console.log(
            `   [HASH:NEAR] Generating SimHash (Doc): ${data.fileName}`,
          );
          const result = await generateFileSimHash(data.absolutePath);
          nearHashValue = result?.hash.toString();
          nearAlgorithm = "simhash";
        }

        if (nearHashValue) {
          await prisma.fileHash.upsert({
            where: {
              fileMetaId_hashType: {
                fileMetaId: entry.id,
                hashType: "near_field",
              },
            },
            update: { value: nearHashValue, algorithm: nearAlgorithm },
            create: {
              fileMetaId: entry.id,
              sourceType: data.sourceType,
              hashType: "near_field",
              algorithm: nearAlgorithm,
              value: nearHashValue,
            },
          });
          console.log(`   [HASH:NEAR] Success (${nearAlgorithm})`);
        } else if (
          ["image", "video"].includes(data.fileType) ||
          isSimHashable(data.extension)
        ) {
          console.warn(`   [HASH:NEAR] Skipped (Algorithm returned null)`);
        }
      } catch (hashError) {
        console.error(
          `   [HASH:ERROR] ❌ Failed for ${data.fileName}:`,
          hashError.message,
        );
      }
    }

    return entry;
  } catch (err) {
    console.error(
      `[DB:FATAL] ❌ Failed to save ${data.absolutePath}:`,
      err.message,
    );
    return null;
  }
};
export const syncOnBoot = async (sessionId) => {
  console.log(`[BootSync] Starting sync for session: ${sessionId}`);
  let isChanged = false; // Local counters for session-level update
  let sessionFilesCountDelta = 0;
  let sessionSizeDelta = BigInt(0);
  const session = await prisma.scanSession.findUnique({
    where: { id: sessionId },
    include: { files: true },
  });

  if (!session) return;

  const dbFilesMap = new Map();
  session.files.forEach((f) => dbFilesMap.set(f.absolutePath, f));

  const createSingleFileEntry = async (
    sessionId,
    fullPath,
    fileName,
    stats,
    parentId,
  ) => {
    const fileData = {
      scanSessionId: sessionId,
      sourceType: "local",
      absolutePath: fullPath,
      fileName: fileName,
      extension: path.extname(fileName),
      size: BigInt(stats.size),
      isFolder: stats.isDirectory(),
      parentId: parentId, // UUID string
      createdAt: stats.birthtime,
      modifiedAt: stats.mtime,
      accessedAt: stats.atime,
      fileType: determineFileType(fileName),
      hidden: fileName.startsWith("."),
    };

    await saveEntry(fileData); // Return stats to caller - don't modify global here

    if (!fileData.isFolder) {
      return { filesCount: 1, sizeCount: BigInt(stats.size) };
    }
    return { filesCount: 0, sizeCount: BigInt(0) };
  };

  const checkAndPatch = async (currentPath, parentUuid = null) => {
    const folderName = path.basename(currentPath);
    console.log(`\n[Sync:Step] 🔍 Checking Directory: ${folderName}`);

    try {
      const entries = await fs.readdir(currentPath, { withFileTypes: true });
      console.log(`[Sync:Data] Found ${entries.length} items in ${folderName}`);

      let currentFolderSize = BigInt(0);
      let currentFolderFilesCount = 0;
      let oldestCreated = new Date();
      let latestAccessed = new Date(0);

      for (const entry of entries) {
        const fullPath = path.join(currentPath, entry.name);
        const fileName = entry.name;

        let stats;
        try {
          stats = await fs.stat(fullPath);
        } catch (e) {
          console.warn(`  ⚠️  [Sync:Skip] Inaccessible: ${fileName}`);
          continue;
        }

        const isThisFolderIgnored = shouldIgnorePath(fullPath);
        const dbEntry = dbFilesMap.get(fullPath); // --- HANDLE FOLDER RECORD ---

        if (entry.isDirectory()) {
          console.log(`  📂 [Folder] Analyzing: ${fileName}`);

          const currentFolder = await saveEntry({
            scanSessionId: sessionId,
            absolutePath: fullPath,
            sourceType: "local",
            extension: path.extname(fileName),
            fileName: fileName,
            isFolder: true,
            parentId: parentUuid,
            isIgnored: isThisFolderIgnored,
            size: BigInt(0),
            createdAt: stats.birthtime,
            modifiedAt: stats.mtime,
            accessedAt: stats.atime,
          });

          if (!currentFolder?.id) {
            console.error(
              `  ❌ [Sync:Error] DB Upsert failed for folder: ${fileName}`,
            );
            dbFilesMap.delete(fullPath);
            continue;
          }

          if (isThisFolderIgnored) {
            console.log(`  🚫 [Sync:Ignore] Skipping content of: ${fileName}`);
            dbFilesMap.delete(fullPath);
            currentFolderFilesCount++;
            if (!dbEntry) sessionFilesCountDelta++;
            continue;
          }

          if (!dbEntry) {
            console.log(
              `  🆕 [Sync:NewFolder] New folder: ${fileName} -> Starting WALK`,
            );
            isChanged = true;
            const subtree = await walk(sessionId, fullPath, currentFolder.id);

            currentFolderSize += subtree.size;
            currentFolderFilesCount += subtree.filesCount;
            sessionFilesCountDelta += subtree.filesCount || 0;
            sessionSizeDelta += subtree.size || BigInt(0);

            if (subtree.minCreated < oldestCreated)
              oldestCreated = subtree.minCreated;
            if (subtree.maxAccessed > latestAccessed)
              latestAccessed = subtree.maxAccessed;
          } else {
            console.log(
              `  ⏬ [Sync:Recurse] Entering existing folder: ${fileName}`,
            );
            const subtree = await checkAndPatch(fullPath, dbEntry.id);

            currentFolderSize += subtree.size;
            currentFolderFilesCount += subtree.filesCount;

            if (subtree.minCreated < oldestCreated)
              oldestCreated = subtree.minCreated;
            if (subtree.maxAccessed > latestAccessed)
              latestAccessed = subtree.maxAccessed;

            await prisma.fileMeta.update({
              where: { id: dbEntry.id },
              data: {
                size: subtree.size,
                createdAt: subtree.minCreated,
                accessedAt: subtree.maxAccessed,
                modifiedAt: stats.mtime,
              },
            });
          }
        } else // --- HANDLE FILE RECORD (New Logs Added Here) ---
        {
          console.log(`  📄 [File] Analyzing: ${fileName}`);

          if (!dbEntry) {
            // CASE: New File
            console.log(
              `    🆕 [Sync:NewFile] Adding to DB: ${fileName} | Size: ${stats.size} bytes`,
            );
            isChanged = true;
            const result = await createSingleFileEntry(
              sessionId,
              fullPath,
              fileName,
              stats,
              parentUuid,
            );

            sessionFilesCountDelta += result.filesCount;
            sessionSizeDelta += result.sizeCount;
            currentFolderSize += BigInt(stats.size);
            currentFolderFilesCount += 1;
          } else {
            // CASE: Existing File
            const dbMtime = new Date(dbEntry.modifiedAt).getTime();
            const diskMtime = stats.mtime.getTime();
            const diskSize = BigInt(stats.size);
            const dbSize = BigInt(dbEntry.size); // Check if metadata actually changed

            if (diskMtime > dbMtime || diskSize !== dbSize) {
              console.log(
                `    🆙 [Sync:UpdateFile] Changes detected in: ${fileName}`,
              );
              console.log(
                `      └─ MTime: ${new Date(dbMtime).toISOString()} -> ${stats.mtime.toISOString()}`,
              );
              console.log(`      └─ Size:  ${dbSize} -> ${diskSize} bytes`);

              isChanged = true;
              sessionSizeDelta += diskSize - dbSize;

              await saveEntry({
                scanSessionId: sessionId,
                sourceType: "local",
                absolutePath: fullPath,
                fileName: fileName,
                extension: path.extname(fileName),
                size: diskSize,
                isFolder: false,
                parentId: parentUuid,
                createdAt: stats.birthtime,
                modifiedAt: stats.mtime,
                accessedAt: stats.atime,
                fileType: determineFileType(fileName),
                hidden: fileName.startsWith("."),
              });
            } else {
              console.log(`    ✅ [Sync:Keep] File unchanged: ${fileName}`);
            }

            currentFolderSize += diskSize;
            currentFolderFilesCount += 1;
          } // Updating current folder metadata boundary

          if (stats.birthtime < oldestCreated) oldestCreated = stats.birthtime;
          if (stats.atime > latestAccessed) latestAccessed = stats.atime;
        } // Mark as "Found on Disk"

        dbFilesMap.delete(fullPath);
      }

      console.log(
        `📊 [Sync:Summary] Folder "${folderName}" done. Subtotal Size: ${currentFolderSize}, Files: ${currentFolderFilesCount}`,
      );

      return {
        size: currentFolderSize,
        filesCount: currentFolderFilesCount,
        minCreated: oldestCreated,
        maxAccessed: latestAccessed,
      };
    } catch (err) {
      console.error(
        `❌ [Sync:Fatal] Error in checkAndPatch for ${currentPath}:`,
        err.message,
      );
      return {
        size: BigInt(0),
        filesCount: 0,
        minCreated: new Date(),
        maxAccessed: new Date(),
      };
    }
  };

  const roots = JSON.parse(session.localRootPaths || "[]"); // --- Root Paths Loop ---

  for (const root of roots) {
    let rootEntry = await prisma.fileMeta.findUnique({
      where: {
        absolutePath_scanSessionId: {
          absolutePath: root,
          scanSessionId: sessionId,
        },
      },
      select: { id: true },
    });
    if (!rootEntry) {
      console.warn(`[BootSync] Root entry not found for ${root}, skipping`);
      continue;
    }
    const rootId = rootEntry.id;
    console.log(`[BootSync] Processing root: ${root} (ID: ${rootId})`);
    await checkAndPatch(root, rootId);
  } // --- Handling Deletions (Jo files Map mein reh gayi) ---

  if (dbFilesMap.size > 0) {
    isChanged = true;

    const deletedItems = Array.from(dbFilesMap.values()); // Root items ko filter out karo (jinka parentId null hai)
    const deletableItems = deletedItems.filter(
      (item) => item.parentId !== null,
    );
    if (deletableItems.length > 0) {
      console.log(
        `\n[DEBUG] 🗑️ Items marked for deletion (${deletableItems.length}):`,
      );
      const tableData = deletableItems.map((item) => ({
        ID: item.id,
        Name: item.fileName,
        Type: item.isFolder ? "Folder" : "File",
        Size: item.isFolder ? "-" : `${item.size} bytes`,
        SessionID: item.scanSessionId,
        Path: item.absolutePath,
      }));

      console.table(tableData);
    } // Agar sirf root items hain toh log karo but delete nahi karo

    if (deletableItems.length === 0) {
      console.log(
        `[BootSync] Only root items remain in dbFilesMap. Skipping deletion.`,
      );
    } else {
      let deletedItemsCount = 0; // Files + Folders count
      let deletedFilesSize = BigInt(0);
      const deletedIds = []; // Data for DeletedRecord table

      const deletedRecordsData = [];

      deletableItems.forEach((item) => {
        deletedIds.push(item.id); // Audit record taiyar karo

        deletedRecordsData.push({
          fileId: item.id,
          scanSessionId: sessionId,
        }); // Agar ye file hai toh seedhe count karo

        deletedItemsCount += 1; // File ko count mein shamil karo
        if (!item.isFolder) {
          deletedFilesSize += BigInt(item.size || 0);
        }
      }); // Update session deltas

      sessionFilesCountDelta -= deletedItemsCount;
      sessionSizeDelta -= deletedFilesSize;

      console.log(
        `[BootSync] Archiving and Deleting ${deletedIds.length} items. Items: ${deletedItemsCount}, Size: ${deletedFilesSize}`,
      ); // 1. Transaction use karein taaki data consistent rahe

      await prisma.$transaction([
        // Pehle audit table mein entries daalo
        prisma.deletedRecord.createMany({
          data: deletedRecordsData,
        }), // Fir actual metadata delete karo
        prisma.fileMeta.deleteMany({
          where: { id: { in: deletedIds } },
        }),
      ]);
      for (const id of deletedIds) {
        console.log(
          `[BootSync] Cleaning up associated data for deleted ID: ${id}`,
        );
        await cleanupEverywhere(id);
      }

      console.log(`[BootSync] Cleanup and Audit logging complete.`);
    }
  } // --- FINAL SESSION UPDATE ---

  if (isChanged) {
    console.log(
      `[BootSync] Applying final changes to ScanSession: ${sessionId}`,
    );

    await prisma.scanSession.update({
      where: { id: sessionId },
      data: {
        // Atomic increment/decrement
        totalFiles: { increment: sessionFilesCountDelta },
        totalSize: { increment: sessionSizeDelta },
        updatedAt: new Date(),
      },
    });
  }

  console.log(
    `[BootSync] Sync completed. Final Stats Delta -> Files: ${sessionFilesCountDelta}, Size: ${sessionSizeDelta}`,
  );
};
