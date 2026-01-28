
puts "hello world"

puts "welcome to the world of Ruby"
puts "Do you got my friend"

puts "hello world"

puts "welcome to the world of Ruby"
puts "Do you got my friend"

puts "hello world"

puts "welcome to the world of Ruby"
puts "Do you got my friend"
puts "hello world"

puts "welcome to the world of Ruby"
puts "Do you got my friend"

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
      return { size: BigInt(0), count: 1, filesCount: 0, minCreated, maxAccessed };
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

          if (subtreeData.minCreated < minCreated) minCreated = subtreeData.minCreated;
          if (subtreeData.maxAccessed > maxAccessed) maxAccessed = subtreeData.maxAccessed;
        } else {
          // File Processing
          console.log(`[WALK:FILE] 📄 Found: ${entry.name} (${stats.size} bytes)`);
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
            })
          );

          if (batchPromises.length >= 50) {
            console.log(`[WALK:DB_FLUSH] Syncing batch of 50 files for ${fileName}...`);
            await Promise.all(batchPromises);
            batchPromises.length = 0;
          }
        }
      } catch (err) {
        console.error(`[WALK:ITEM_ERROR] Failed item ${fullPath}: ${err.message}`);
      }
      // finally block yahan se hata diya gaya hai taaki loop chalta rahe
    }
    // --- LOOP END ---

    if (batchPromises.length > 0) {
      console.log(`[WALK:DB_FLUSH] Final batch for ${fileName}: ${batchPromises.length} files`);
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

    console.log(`[WALK:COMPLETE] ✅ ${fileName} summarized: ${totalItems} items, ${folderSize} bytes`);

    return {
      size: folderSize,
      count: totalItems + 1,
      filesCount: folderFilesCount,
      minCreated,
      maxAccessed,
    };

  } catch (err) {
    console.error(`[WALK:FATAL] ❌ Failed to access dir ${currentPath}:`, err.message);
    return { size: BigInt(0), count: 0, filesCount: 0, minCreated, maxAccessed };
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