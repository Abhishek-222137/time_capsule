import prisma from "../../../prisma.js";
import { generateFileSimHash, generatePHash } from "../../utils/hasher.js";
import { selectBaseFile } from "../../utils/selectBaseFile.js";
import {
  calculatePHashSimilarity,
  calculateSimHashSimilarity,
  isSimHashable,
} from "../duplicate.service.js";
import { queueNearDuplicateAnalysis } from "../queueNearDuplicateAnalysis.js";

export const detectExactDuplicateForFile = async (
  sessionId,
  fileId,
  hashValue,
) => {
  try {
    console.log(
      `[EXACT_DUP][START] Processing file: ${fileId} | Session: ${sessionId} | Hash: ${hashValue.substring(0, 8)}...`,
    );

    // 1. Check existing hashes (Database search for same hash)
    const existingHashes = await prisma.fileHash.findMany({
      where: {
        value: hashValue,
        hashType: "exact",
        file: { scanSessionId: sessionId },
        NOT: { fileMetaId: fileId },
      },
      include: { file: true },
    });

    if (existingHashes.length === 0) {
      console.log(
        `[EXACT_DUP][INFO] No duplicate candidates found for hash: ${hashValue.substring(0, 8)}`,
      );
      return;
    }

    console.log(
      `[EXACT_DUP][MATCH] Found ${existingHashes.length} existing files with same hash. Proceeding to grouping...`,
    );

    // 2. Identify Group (Checking if any existing match is already part of a group)
    const searchId = `"${existingHashes[0].fileMetaId}"`;
    const existingGroup = await prisma.duplicateGroup.findFirst({
      where: {
        scanSessionId: sessionId,
        duplicateType: "exact",
        fileIds: { contains: searchId },
      },
    });

    if (existingGroup) {
      console.log(
        `[EXACT_DUP][GROUP_FOUND] Existing group detected: ${existingGroup.id}. Attempting to add file...`,
      );

      const currentIds = JSON.parse(existingGroup.fileIds);

      if (!currentIds.includes(fileId)) {
        currentIds.push(fileId);

        // Fetch all files to select best one (Keep recommendation logic)
        const groupFiles = await prisma.fileMeta.findMany({
          where: { id: { in: currentIds } },
        });

        const baseFile = selectBaseFile(groupFiles);

        await prisma.duplicateGroup.update({
          where: { id: existingGroup.id },
          data: {
            fileIds: JSON.stringify(currentIds),
            potentialSaving: baseFile
              ? BigInt(baseFile.size) * BigInt(currentIds.length - 1)
              : 0n,
            recommendedKeepFileId: baseFile?.id || currentIds[0],
          },
        });
        console.log(
          `[EXACT_DUP][SUCCESS] File ${fileId} appended to existing group: ${existingGroup.id}`,
        );
      } else {
        console.log(
          `[EXACT_DUP][SKIP] File ${fileId} is already present in group: ${existingGroup.id}`,
        );
      }
    } else {
      console.log(
        `[EXACT_DUP][NEW_GROUP] No existing group for this hash. Creating a new entry...`,
      );

      // Create New Group
      const newFileIds = [existingHashes[0].fileMetaId, fileId];
      const groupFiles = await prisma.fileMeta.findMany({
        where: { id: { in: newFileIds } },
      });

      const baseFile = selectBaseFile(groupFiles);

      const createdGroup = await prisma.duplicateGroup.create({
        data: {
          scanSessionId: sessionId,
          duplicateType: "exact",
          contentType: baseFile?.fileType || existingHashes[0].file.fileType,
          fileIds: JSON.stringify(newFileIds),
          potentialSaving: baseFile
            ? BigInt(baseFile.size) * BigInt(newFileIds.length - 1)
            : 0n,
          crossSource: existingHashes.some((h) => h.sourceType === "gdrive"),
          recommendedKeepFileId: baseFile?.id || newFileIds[0],
        },
      });
      console.log(
        `[EXACT_DUP][SUCCESS] New duplicate group created: ${createdGroup.id} for file: ${fileId}`,
      );
    }
  } catch (error) {
    console.error(
      `[EXACT_DUP][ERROR] Fatal error during duplicate detection for file ${fileId}:`,
      error.message,
    );
  }
};

const waitForFileRelease = async (filePath, retries = 5) => {
  for (let i = 0; i < retries; i++) {
    try {
      // Try to open file in read-write mode to see if it's locked
      const handle = await fs.open(filePath, "r+");
      await handle.close();
      return true; // File is free!
    } catch (err) {
      console.log(
        `[RETRY] File still locked, waiting... (${i + 1}/${retries})`,
      );
      await new Promise((res) => setTimeout(res, 1500)); // 1.5 sec ka gap
    }
  }
  return false;
};
export const detectNearDuplicateForFile = async (sessionId, fileId) => {
  const startTime = Date.now();
  try {
    const file = await prisma.fileMeta.findUnique({ where: { id: fileId } });
    if (!file || file.isFolder) return;

    console.log(
      `\n[START_NEAR_DUP]  Processing: "${file.fileName}" (ID: ${fileId})`,
    );

    let hashValue = null;
    let algorithm = "";
    const targetHashType = "near_field";  

    // --- 1. Hash Generation ---
    if (["image", "video"].includes(file.fileType)) {
      // console.log(
      //   `[ANALYSIS] Waiting for OS to release handle for: ${file.fileName}`,
      // );
      // const isReady = await waitForFileRelease(file.absolutePath);
 
      // if (isReady) {
        console.log(`[ANALYSIS][NEAR] Triggering pHash for: ${file.fileName}`);
        console.log(`[HASH]  Generating pHash for ${file.fileType}...`);
        hashValue = await generatePHash(file.absolutePath, file.fileType);
        algorithm = "phash";
        // queueNearDuplicateAnalysis(sessionId,file);
        // return;
      // } else {
      //   console.error(
      //     `[ANALYSIS][FAIL] File remained busy too long: ${file.fileName}`,
      //   );
      // }
    } else if (isSimHashable(file.extension)) {
      console.log(`[HASH]  Generating SimHash for document...`);
      const result = await generateFileSimHash(file.absolutePath);
      hashValue = result.hash;
      algorithm = "simhash";
      if (hashValue) {
        await prisma.fileMeta.update({
          where: { id: file.id },
          data: { tags: JSON.stringify(result.autoTags || []) },
        });
        console.log(`[TAGS]  Auto-tagged: ${result.autoTags?.join(", ")}`);
      }
    }

    if (!hashValue) {
      console.log(`[SKIP] ⏭ No hash generated (Unsupported format or empty).`);
      return;
    }

    const finalHashStr =
      typeof hashValue === "bigint"
        ? hashValue.toString(16)
        : hashValue.toString();
    console.log(
      `[HASH]  Algorithm: ${algorithm} | Value: ${finalHashStr.substring(0, 12)}...`,
    );

    await prisma.fileHash.upsert({
      where: {
        fileMetaId_hashType: { fileMetaId: fileId, hashType: targetHashType },
      },
      update: { value: finalHashStr, algorithm },
      create: {
        fileMetaId: fileId,
        sourceType: "local",
        hashType: targetHashType,
        algorithm,
        value: finalHashStr,
      },
    });

    // --- 2. Existing Group Search ---
    const existingNearGroups = await prisma.duplicateGroup.findMany({
      where: { scanSessionId: sessionId, duplicateType: "near" },
    });

    console.log(
      `[MATCH] 📂 Comparing with ${existingNearGroups.length} existing groups...`,
    );

    const leaderIds = existingNearGroups.map((g) => JSON.parse(g.fileIds)[0]);
    const leaderHashes = await prisma.fileHash.findMany({
      where: {
        fileMetaId: { in: leaderIds },
        algorithm,
        hashType: targetHashType,
      },
    });

    let joinedExistingGroup = false;

    for (const group of existingNearGroups) {
      const gFileIds = JSON.parse(group.fileIds);
      const lHash = leaderHashes.find((h) => h.fileMetaId === gFileIds[0]);

      if (lHash) {
        const sim =
          algorithm === "phash"
            ? calculatePHashSimilarity(finalHashStr, lHash.value)
            : calculateSimHashSimilarity(finalHashStr, lHash.value);

        if (sim > 0.85) {
          console.log(
            `[MATCH] 🎯 Found Match! Similarity: ${(sim * 100).toFixed(1)}% with Group ID: ${group.id}`,
          );
          if (!gFileIds.includes(fileId)) {
            gFileIds.push(fileId);
            await prisma.duplicateGroup.update({
              where: { id: group.id },
              data: { fileIds: JSON.stringify(gFileIds) },
            });
            console.log(`[UPDATE] ➕ File added to existing group.`);
          }
          joinedExistingGroup = true;
          break;
        }
      }
    }

    // --- 3. New Group Creation Phase ---
    if (!joinedExistingGroup) {
      console.log(
        `[MATCH] 🔎 No existing groups matched. Checking against ungrouped files...`,
      );
      const otherHashes = await prisma.fileHash.findMany({
        where: {
          hashType: targetHashType,
          algorithm,
          file: { scanSessionId: sessionId },
          NOT: { fileMetaId: fileId },
          // Filter out files that are already in ANY duplicate group
        },
        take: 50,
      });

      for (const target of otherHashes) {
        const sim =
          algorithm === "phash"
            ? calculatePHashSimilarity(finalHashStr, target.value)
            : calculateSimHashSimilarity(finalHashStr, target.value);

        if (sim > 0.85) {
          console.log(
            `[NEW_GROUP] 🆕 Creating new cluster. Similarity: ${(sim * 100).toFixed(1)}%`,
          );
          await prisma.duplicateGroup.create({
            data: {
              scanSessionId: sessionId,
              duplicateType: "near",
              contentType: file.fileType,
              fileIds: JSON.stringify([target.fileMetaId, fileId]),
              similarityScore: sim,
              potentialSaving: BigInt(file.size), // Fix: Yahan size store karo
            },
          });
          joinedExistingGroup = true;
          break;
        }
      }
    }

    if (!joinedExistingGroup)
      console.log(
        `[FINISH] ⚪ No near-duplicates found for "${file.fileName}".`,
      );

    const duration = (Date.now() - startTime) / 1000;
    console.log(`[TIME] ⏱️ Processed in ${duration.toFixed(2)}s\n`);
  } catch (error) {
    if (error.message === "FILE_BUSY") throw error;
    console.error(
      `[NEAR_DUP_ERR] 🔴 Critical Error for ${fileId}:`,
      error.message,
    );
  }
};
