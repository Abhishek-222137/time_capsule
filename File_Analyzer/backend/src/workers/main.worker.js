import { detectNamingAnomalies } from "../services/anomaly.service.js";
import {
  detectExactDuplicates,
  detectNearDuplicates,
} from "../services/duplicate.service.js";
import { detectInefficiencies } from "../services/inefficiency.service.js";
import { startLocalScan } from "../services/localScanner.service.js"; // Isko thoda refactor karna hoga niche dekh
import { generateFileSimHash, generatePHash } from "../utils/hasher.js";
import { initializeSystemSync } from "../utils/onBootSync.js";
import { initWatchTargets } from "../watch/watchTarget.manager.js";

export default async ({ taskType, data }) => {
  switch (taskType) {
    // Yahan initial scan ka logic chalega
    case "START_LOCAL_SCAN":
      // Yahan data.sessionId aur data.mappedPaths pass honge
      return await startLocalScan(data.sessionId, data.mappedPaths);

    case "DETECT_DUPLICATES_BATCH":
      // Dono parallel mein chala sakte hain
      await detectExactDuplicates(data.sessionId);
      await detectNearDuplicates(data.sessionId);
      // return await Promise.all([
      //   detectExactDuplicates(data.sessionId), // Files worker khud DB se uthayega
      //   detectNearDuplicates(data.sessionId),
      // ]);
      return;

    case "DETECT_ANOMALIES_BATCH":
      return await Promise.all([
        detectNamingAnomalies(data.sessionId),
        detectInefficiencies(data.sessionId),
      ]);

    case "NEAR_DUPLICATE_HASH": { 
      const { absolutePath, fileType } = data;
      if (["image", "video"].includes(fileType)) {
        const hash = await generatePHash(absolutePath, fileType);
        return hash;
      }   
    }
 
    case "START_BOOT_SYNC":
      console.log("[WORKER] Executing BootSync...");
      return await initializeSystemSync();

    case "START_WATCHER":
      console.log("[WORKER] Starting Watcher Service...");
      await initWatchTargets();
      // Ek infinite promise add karo taaki worker exit na kare
      await new Promise(() => {});
      return;

    default:
      throw new Error(`Unknown task type: ${taskType}`);
  }
};
