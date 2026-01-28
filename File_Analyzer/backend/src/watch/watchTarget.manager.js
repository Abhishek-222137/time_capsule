import path from "path";
import { ensureWatcher } from "./chokidar.watcher.js";
import { stopWatcher } from "./chokidar.watcher.js";
import { shouldIgnorePath } from "../utils/ignore.util.js";

// watchPath -> Set(sessionIds)
const watchRegistry = new Map();

// Normalize path (important for Windows / Linux)
const normalize = (p) => path.resolve(p);

//  Check if parentPath already covers childPath
const isChildPath = (parent, child) => {
  const rel = path.relative(parent, child);
  return !!rel && !rel.startsWith("..") && !path.isAbsolute(rel);
};

export const initWatchTargets = async () => {
  const sessions = await prisma.scanSession.findMany({
    where: {
      status: "completed",
      sources: { contains: "local" },
    },
  });  

  for (const session of sessions) {
    registerWatchForSession(session);
  }

  console.log("WatchTargets initialized");
};

export const registerWatchForSession = async (session) => {
  const paths = JSON.parse(session.localRootPaths || "[]");
  console.log(
    `[WATCHER_REGISTRY] Registering session: ${session.id} | Name: ${session.scanName}`,
  );

  for (const rawPath of paths) {
    const watchPath = path.resolve(rawPath);
    console.log(`[WATCHER_REGISTRY] Processing path: ${watchPath}`);

    let isAlreadyWatched = false;

    // CASE 1: Check if new path is already covered by an existing watcher
    for (const existingPath of watchRegistry.keys()) {
      if (isChildPath(existingPath, watchPath) || existingPath === watchPath) {
        watchRegistry.get(existingPath).add(session.id);
        isAlreadyWatched = true;
        break;
      }
    }

    if (isAlreadyWatched) continue;

    // CASE 2: Check if new path is a parent of existing watchers (Consolidation)
    for (const [existingPath, sids] of watchRegistry.entries()) {
      if (shouldIgnorePath(watchPath)) {
        console.log(
          `[WATCHER_REGISTRY] Skipping ignore-listed path: ${watchPath}`,
        );
        return;
      }
      if (isChildPath(watchPath, existingPath)) {
        await stopWatcher(existingPath); // Close the physical watcher

        if (!watchRegistry.has(watchPath))
          watchRegistry.set(watchPath, new Set());

        // Transfer all session IDs from sub-path to the new parent path
        sids.forEach((id) => {
          watchRegistry.get(watchPath).add(id);
        });
        watchRegistry.delete(existingPath);
      }
    }

    // CASE 3: Create new watcher if not handled by Case 1 or 2
    if (!watchRegistry.has(watchPath)) {
      watchRegistry.set(watchPath, new Set());
    }

    watchRegistry.get(watchPath).add(session.id);

    ensureWatcher(watchPath);
  }

  console.log(
    `[WATCHER_REGISTRY] Registration complete. Total active watch points: ${watchRegistry.size}`,
  );
};

//  * Find affected sessions for a given file path
export const getAffectedSessions = (filePath) => {
  const absPath = normalize(filePath);
  const affected = new Set();

  for (const [watchPath, sessionIds] of watchRegistry.entries()) {
    if (isChildPath(watchPath, absPath) || watchPath === absPath) {
      sessionIds.forEach((id) => affected.add(id));
    }
  }

  return [...affected];
};


