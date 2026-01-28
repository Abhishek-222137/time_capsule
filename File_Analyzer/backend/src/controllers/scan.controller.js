import prisma from "../../prisma.js";
import fs from "fs";
import { stat, opendir } from "node:fs/promises";
import path from "path";
import { detectNamingAnomalies } from "../services/anomaly.service.js";
import {
  detectExactDuplicates,
  detectNearDuplicates,
} from "../services/duplicate.service.js";
import { detectInefficiencies } from "../services/inefficiency.service.js";
import { startLocalScan } from "../services/localScanner.service.js";
import { emitToSession } from "../websocket/ws.server.js";
import { registerWatchForSession } from "../watch/watchTarget.manager.js";
import { workerPool } from "../services/scanner.pool.js";

export const triggerScan = async (req, res) => {
  try {
    // console.log("inside the trigger scan");

    const { scanName, sources, localPaths = [], driveIds = [] } = req.body;
    console.log(scanName);

    const invalidPaths = [];
    const mappedPaths = localPaths.map((p) => {
      const cleanPath = p.startsWith("/")
        ? p
        : path.join("/scan_data", p.replace(/\\/g, "/"));

      // Check karo path asliyat mein exist karta hai ya nahi
      if (!fs.existsSync(cleanPath)) {
        invalidPaths.push(cleanPath);
      }
      return cleanPath;
    });

    // --- AGAR INVALID PATH MILE TO YAHI ROK DO ---
    if (invalidPaths.length > 0) {
      console.error(
        `[VALIDATION_ERROR] Accessible paths missing: ${invalidPaths.join(", ")}`,
      );
      return res.status(400).json({
        success: false,
        message:
          "Kuch paths accessible nahi hain. Please check your docker mounts or path names.",
        invalidPaths: invalidPaths,
      });
    }

    const session = await prisma.scanSession.create({
      data: {
        scanName,
        sources: sources.join(","),
        localRootPaths: JSON.stringify(mappedPaths),
        driveRootFolderIds: JSON.stringify(driveIds),
        status: "scanning",
        startTime: new Date(),
      },
    });
    // console.log(session);

    res.status(201).json({
      message: "Scan initialized",
      success: true,
      sessionId: session.id,
    });

    // Background Pipeline
    (async () => {
      const sessionId = session.id;

      try {
        emitToSession(sessionId, "scan_started", {
          phase: "Scanning Directories",
          progress: 0,
        });

        // ---------- SCANNING ----------
        emitToSession(sessionId, "phase_started", {
          phase: "Scanning Files",
          progress: 10,
        });
        if (sources.includes("local")) {
          await workerPool.run({
            taskType: "START_LOCAL_SCAN",
            data: { sessionId, mappedPaths },
          });
        }

        emitToSession(sessionId, "phase_completed", {
          phase: "Scanning Files",
          progress: 30,
        });

        // Database update status
        await prisma.scanSession.update({
          where: { id: sessionId },
          data: { status: "analyzing" },
        });

        // 2. DUPLICATE DETECTION (Phase 2 - Parallel)
        emitToSession(sessionId, "phase_started", {
          phase: "Duplicate Detection (Exact & Near)",
          progress: 40,
        });

        await workerPool.run({
          taskType: "DETECT_DUPLICATES_BATCH",
          data: { sessionId },
        });

        emitToSession(sessionId, "phase_completed", {
          phase: "Duplicate Detection",
          progress: 70,
        });

        // 3. ANOMALIES & INEFFICIENCIES (Phase 3 - Parallel)
        // emitToSession(sessionId, "phase_started", {
        //   phase: "Advanced Analysis",
        //   progress: 75,
        // });

        // await workerPool.run({
        //   taskType: "DETECT_ANOMALIES_BATCH",
        //   data: { sessionId },
        // });

        // emitToSession(sessionId, "phase_completed", {
        //   phase: "Advanced Analysis",
        //   progress: 95,
        // });

        // 4. FINAL UPDATE
        await prisma.scanSession.update({
          where: { id: sessionId },
          data: { status: "completed", endTime: new Date() },
        });

        emitToSession(sessionId, "scan_completed", {
          sessionId,
          progress: 100,
        });

        // await registerWatchForSession(session);
      } catch (err) {
        console.error("Pipeline Error:", err);
        await prisma.scanSession.update({
          where: { id: sessionId },
          data: { status: "failed" },
        });
        emitToSession(sessionId, "scan_error", { message: err.message });
      }
    })();
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};
