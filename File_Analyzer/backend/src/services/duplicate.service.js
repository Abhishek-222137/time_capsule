import prisma from "../../prisma.js";
import {
  generateSHA256,
  generatePHash,
  generateFileSimHash,
} from "../utils/hasher.js";
import { selectBaseFile } from "../utils/selectBaseFile.js";
import { emitToSession } from "../websocket/ws.server.js";
import { queueNearDuplicateAnalysis } from "./queueNearDuplicateAnalysis.js";

// EXACT DUPLICATES LOGIC (For All Files)

export const detectExactDuplicates = async (sessionId) => {
  try {
    console.log(
      `\n[ANALYSIS_START] 🚀 Starting Exact Hashing for Session: ${sessionId}`,
    );

    let cursor = null;
    const batchSize = 1000;
    let totalBatchFiles = 0;
    let successCount = 0;

    while (true) {
      const filesBatch = await prisma.fileMeta.findMany({
        take: batchSize,
        skip: cursor ? 1 : 0,
        cursor: cursor ? { id: cursor } : undefined,
        where: {
          scanSessionId: sessionId,
          isFolder: false,
          isIgnored: false,
        },
        orderBy: { id: "asc" },
      });

      if (filesBatch.length === 0) break;

      console.log(
        `\n[HASHING_BATCH] 📦 Fetching next ${filesBatch.length} files...`,
      );

      for (const file of filesBatch) {
        totalBatchFiles++;
        try {
          const existingHash = await prisma.fileHash.findFirst({
            where: { fileMetaId: file.id, hashType: "exact" },
          });

          if (existingHash) {
            console.log(`  [SKIP] ${file.fileName} | Hash already exists.`);
            continue;
          }

          console.log(
            `  [HASHING] ⚙️ SHA256: ${file.fileName} (${(Number(file.size) / (1024 * 1024)).toFixed(2)} MB)`,
          );

          const hashValue = await generateSHA256(file.absolutePath);

          await prisma.fileHash.create({
            data: {
              fileMetaId: file.id,
              sourceType: file.sourceType,
              hashType: "exact",
              algorithm: "sha256",
              value: hashValue,
            },
          });

          console.log(`  [SUCCESS] ✅ ${file.fileName}`);
          successCount++;
        } catch (err) {
          console.error(
            `  [SKIP_FILE] ❌ Failed to hash ${file.fileName}: ${err.message}`,
          );
        }
      }
      cursor = filesBatch[filesBatch.length - 1].id;
    }

    try {
      console.log(
        `\n[GROUPING] 🔗 Creating groups for ${successCount} new hashes...`,
      );
      await groupExactDuplicates(sessionId);
    } catch (groupErr) {
      console.error(
        "[GROUP_ERROR] ❌ Grouping phase failed:",
        groupErr.message,
      );
    }

    console.log(`\n[ANALYSIS_COMPLETE] ✅ Finished.
    Total Files in Batch: ${totalBatchFiles}
    New Hashes Created: ${successCount}`);
  } catch (error) {
    console.error("\n[CRITICAL_ERROR] detectExactDuplicates:", error);
    throw error;
  }
};

const groupExactDuplicates = async (sessionId) => {
  await prisma.duplicateGroup.deleteMany({
    where: { scanSessionId: sessionId, duplicateType: "exact" },
  });

  const duplicateHashes = await prisma.fileHash.groupBy({
    by: ["value"],
    where: {
      file: { scanSessionId: sessionId },
      hashType: "exact",
    },
    _count: { value: true },
    having: { value: { _count: { gt: 1 } } },
  });

  for (const item of duplicateHashes) {
    const filesWithHash = await prisma.fileHash.findMany({
      where: {
        value: item.value,
        file: { scanSessionId: sessionId },
      },
      include: { file: true },
    });

    const files = filesWithHash.map((f) => f.file);
    const baseFile = selectBaseFile(files);
    const fileIds = filesWithHash.map((f) => f.fileMetaId);

    const isCrossSource =
      filesWithHash.some((f) => f.sourceType === "gdrive") &&
      filesWithHash.some((f) => f.sourceType === "local");

    await prisma.duplicateGroup.create({
      data: {
        scanSessionId: sessionId,
        duplicateType: "exact",
        contentType: baseFile?.fileType || filesWithHash[0].file.fileType,
        fileIds: JSON.stringify(fileIds),
        potentialSaving: baseFile
          ? BigInt(baseFile.size) * BigInt(fileIds.length - 1)
          : 0n,
        crossSource: isCrossSource,
        recommendedKeepFileId: baseFile?.id || fileIds[0],
      },
    });
  }
};

// --- NEAR DUPLICATES LOGIC ---

export const detectNearDuplicates = async (sessionId) => {
  try {
    console.log(
      `\n[PHASE: NEAR DUPLICATES] Starting for session: ${sessionId}`,
    );

    let cursor = null;
    const batchSize = 500;
    let processedCount = 0;
    let successCount = 0;
    let failCount = 0;

    while (true) {
      const filesBatch = await prisma.fileMeta.findMany({
        take: batchSize,
        skip: cursor ? 1 : 0,
        cursor: cursor ? { id: cursor } : undefined,
        where: { scanSessionId: sessionId, isFolder: false },
        orderBy: { id: "asc" },
      });

      if (filesBatch.length === 0) break;

      console.log(
        `\n[NEAR-BATCH] Processing batch of ${filesBatch.length} files. (Processed so far: ${processedCount})`,
      );

      for (const file of filesBatch) {
        processedCount++;
        try {
          const existing = await prisma.fileHash.findFirst({
            where: { fileMetaId: file.id, hashType: "near_field" },
          });

          if (existing) {
            console.log(`  [SKIP] ${file.fileName} | Already has Near-Hash.`);
            continue;
          }
          const isHashable = isSimHashable(file.extension);
          console.log(`  [DEBUG] isSimHashable for file ${file.fileName} result: ${isHashable}`);

          let hashValue = null;
          let algorithm = "";

          // Media Logic
          if (["image", "video"].includes(file.fileType)) { 
            // hashValue = await generatePHash(file.absolutePath, file.fileType);
            // algorithm = "phash";
            console.log(
              `[ANALYSIS][NEAR] Triggering pHash for: ${file.fileName}`,
            );
            console.log(`[HASH]  Generating pHash for ${file.fileType}...`);
            // hashValue = await generatePHash(file.absolutePath, file.fileType);
            // algorithm = "phash";
            queueNearDuplicateAnalysis(sessionId,file);
            continue;
          } else if (isSimHashable(file.extension)) {
            console.log(`  [PROCESS]DOCUMENT: ${file.fileName}`);

            const result = await generateFileSimHash(file.absolutePath);

            if (!result) {
              console.log(
                `  [WARNING] SimHash returned NULL for: ${file.fileName}`,
              );
              continue;
            }

            // 1. Tags update logic (Hash ho na ho, tags zaroori hain)
            if (result.autoTags?.length > 0) {
              await prisma.fileMeta.update({
                where: { id: file.id },
                data: { tags: JSON.stringify(result.autoTags) },
              });
              console.log(` [TAGS] Added: ${result.autoTags.join(", ")}`);
            }

            if (result.hash) {
              hashValue = result.hash;
              algorithm = "simhash";
              console.log(
                `  [DEBUG] Hash Generated: ${result.hash.substring(0, 10)}...`,
              );
            } else {
              console.log(
                `  [INFO]Tags found, but content too small for SimHash: ${file.fileName}`,
              );
            }
          } else {
            console.log(
              `  [IGNORE]Format not supported for Near-Hash: ${file.fileName}`,
            );
          }

          // Final Save to DB (Common for Image/Video/Document)
          if (hashValue) {
            await prisma.fileHash.create({
              data: {
                fileMetaId: file.id,
                sourceType: "local",
                hashType: "near_field",
                algorithm: algorithm,
                value: hashValue.toString(),
              },  
            });
            console.log(
              `  [SUCCESS]Generated ${algorithm} for ${file.fileName}`,
            );
            successCount++;
          }
        } catch (fileErr) {
          failCount++;
          console.error(
            `  [FILE_ERROR]Failed ${file.fileName}: ${fileErr.message}`,
          );
        }
      }
      cursor = filesBatch[filesBatch.length - 1].id;
    }

    console.log(
      `\n[PROCESS]Grouping near-duplicates using similarity logic...`,
    );
    await groupNearDuplicates(sessionId);

    console.log(`\n[PHASE: NEAR DUPLICATES] Finished. 
    Total Scanned: ${processedCount}
    Successfully Hashed: ${successCount}
    Failed/Skipped: ${failCount}`);

    await prisma.scanSession.update({
      where: { id: sessionId },
      data: { status: "completed", endTime: new Date() },
    });
  } catch (error) {
    console.error("\n[FATAL ERROR] detectNearDuplicates:", error);
    throw error;
  }
};

export const groupNearDuplicates = async (sessionId) => {
  const allNearHashes = await prisma.fileHash.findMany({
    where: {
      file: { scanSessionId: sessionId },
      hashType: "near_field",
    },
    include: { file: true },
  });

  const groups = [];
  console.log(`[ANALYSIS] Comparing ${allNearHashes.length} near-hashes...`);

  for (const current of allNearHashes) {
    let addedToGroup = false;

    for (const group of groups) {
      if (current.algorithm !== group.algorithm) continue;

      let similarity = 0;
      if (current.algorithm === "phash") {
        similarity = calculatePHashSimilarity(current.value, group.leaderHash);
      } else if (current.algorithm === "simhash") {
        similarity = calculateSimHashSimilarity(
          current.value,
          group.leaderHash,
        );
      }

      if (similarity > 0.85) {
        group.fileIds.push(current.fileMetaId);
        addedToGroup = true;
        console.log(
          `[MATCH] ${current.file.fileName} matches leader with ${(similarity * 100).toFixed(1)}%`,
        );
        break;
      }
    }

    if (!addedToGroup) {
      groups.push({
        leaderHash: current.value,
        algorithm: current.algorithm,
        fileIds: [current.fileMetaId],
        type: current.file.fileType,
      });
    }
  }

  const multiFileGroups = groups.filter((x) => x.fileIds.length > 1);
  console.log(
    `[SAVE] Creating ${multiFileGroups.length} near-duplicate groups in DB.`,
  );

  for (const g of multiFileGroups) {
    await prisma.duplicateGroup.create({
      data: {
        scanSessionId: sessionId,
        duplicateType: "near",
        contentType: g.type,
        fileIds: JSON.stringify(g.fileIds),
        similarityScore: 0.85,
        potentialSaving: BigInt(0),
      },
    });
  }
};
export const isSimHashable = (ext) => {
  if (!ext) return false;

  // Dot remove karke clean extension lo taaki matching consistent rahe
  const cleanExt = ext.toLowerCase().trim().replace(/^\./, "");

  const supported = [
    "txt",
    "js",
    "jsx",
    "ts",
    "tsx",
    "rb",
    "py",
    "cpp",
    "css",
    "html",
    "json",
    "xml",
    "yml",
    "yaml",
    "toml",
    "md",
    "prisma",
    "env",
    "gitignore",
    "gitconfig",
    "csv",
    "pdf",
    "docx",
  ];

  return supported.includes(cleanExt);
};
/**
 * hex1 aur hex2 wahi strings hain jo tere DB mein save hain (32 characters long)
 */
export const calculateSimHashSimilarity = (hex1, hex2) => {
  if (!hex1 || !hex2) return 0;

  // Dono string 32 length ki honi chahiye (128 bits / 4)
  if (hex1.length !== hex2.length) return 0;

  let distance = 0;

  for (let i = 0; i < hex1.length; i++) {
    // Hex character ko integer (4 bits) mein badlo
    const val1 = parseInt(hex1[i], 16);
    const val2 = parseInt(hex2[i], 16);

    let xor = val1 ^ val2;

    while (xor > 0) {
      xor &= xor - 1;
      distance++;
    }
  }

  // Similarity formula: (Total Bits - Different Bits) / Total Bits
  const similarity = (128 - distance) / 128;

  return similarity;
};

export const calculatePHashSimilarity = (hash1, hash2) => {
  if (hash1.length !== hash2.length) return 0;
  let distance = 0;
  for (let i = 0; i < hash1.length; i++) {
    if (hash1[i] !== hash2[i]) distance++;
  }
  return (hash1.length - distance) / hash1.length;
};
