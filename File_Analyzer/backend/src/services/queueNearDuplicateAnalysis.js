import { workerPool } from "./scanner.pool.js";

// In-memory queue to track pending jobs
const pendingNearDuplicates = new Map();

export const queueNearDuplicateAnalysis = (sessionId, file) => {
  if (pendingNearDuplicates.has(file.id)) return;

  console.log(
    `[QUEUE] Scheduling ${file.fileName} for delayed background analysis...`,
  );

  const timerId = setTimeout(async () => {
    try {
      console.log(`[WORKER] Dispatching ${file.fileName} to Picina pool...`);

      const hashValue = await workerPool.run({
        taskType: "NEAR_DUPLICATE_HASH", 
        data: {
          absolutePath: file.absolutePath,
          fileType: file.fileType,
        },
      });

      if (hashValue) {
        await prisma.fileHash.upsert({
          where: {
            fileMetaId_hashType: {
              fileMetaId: file.id,
              hashType: "near_field",
            },
          },
          update: { value: hashValue },
          create: {
            fileMetaId: file.id,
            hashType: "near_field",
            algorithm: "phash",
            value: hashValue,
            sourceType: "local",
          },
        });
        console.log(`[WORKER] Near-hash saved for ${file.fileName}`);
      } 
    } catch (err) {
      console.error(
        `[WORKER] Failed to process ${file.fileName}:`,
        err.message,
      );
    } finally {
      pendingNearDuplicates.delete(file.id);
    }
  }, 10000); // 10 Seconds Cooldown

  pendingNearDuplicates.set(file.id, timerId);
};
