import chokidar from "chokidar";
import path from "path";
import { getAffectedSessions } from "./watchTarget.manager.js";
import { enqueueIncrementalJob } from "../queues/incremental.queue.js";
import { shouldIgnorePath } from "../utils/ignore.util.js";

const watchers = new Map();
const recentEvents = new Map();
const pendingUnlinks = new Map();

const DEDUPE_WINDOW_MS = 1000;
const RENAME_WINDOW_MS = 1000;
const IGNORE_EXTENSIONS = [
  ".db",        // SQLite Databases
  ".db-journal",
  ".sqlite",
  ".log",       // Log files (jo hamesha update hoti rehti hain)
  ".tmp",       // Temp files
  ".temp",
  ".swp",       // Vim swap files
  ".DS_Store",  // macOS noise
  "Thumbs.db",  // Windows noise
];
// --- UTILS ---
const cleanupMaps = () => {
  const now = Date.now();
  // Recent events saaf karo
  for (const [key, timestamp] of recentEvents.entries()) {
    if (now - timestamp > DEDUPE_WINDOW_MS * 2) recentEvents.delete(key);
  }
};

// --- LOGGING HELPER ---
const log = (type, msg) => console.log(`[WATCHER][${type}] ${msg}`);

export const ensureWatcher = (watchPath) => {
  if (watchers.has(watchPath)) return;

  log("SETUP", `Initializing watcher for: ${watchPath}`);

  const watcher = chokidar.watch(watchPath, {
    ignoreInitial: true,
    usePolling: true,
    interval: 100,
    persistent: true,
    ignorePermissionErrors: true,
    ignored: [
      (p) => shouldIgnorePath(p), // Tera custom ignore util
      "**/*.db",                  // SQLite noise
      "**/*.db-journal",
      "**/*.sqlite",
      "**/*.log",
      "**/node_modules/**",       // Sabse bada CPU killer
      "**/.git/**"
    ],
    awaitWriteFinish: { stabilityThreshold: 2000, pollInterval: 100 },
  });

  watcher.on("all", (event, filePath) => {
    if (["add", "addDir", "change", "unlink", "unlinkDir"].includes(event)) {
      handleEvent(event, filePath);
    }
  });

  watchers.set(watchPath, watcher);
};

const handleEvent = async (type, filePath) => {
  const absPath = path.resolve(filePath);
  const sessionIds = getAffectedSessions(absPath);
  const now = Date.now();
  const fileName = path.basename(absPath);
  
  const ext = path.extname(absPath).toLowerCase();

  for (const sessionId of sessionIds) {
    const dedupeKey = `${sessionId}|${absPath}`;

    // 1. Deduplication check
    if (
      recentEvents.has(dedupeKey) &&
      now - recentEvents.get(dedupeKey) < DEDUPE_WINDOW_MS
    ) {
      continue;
    }
    recentEvents.set(dedupeKey, now);

    if (
      type === "change" &&
      (IGNORE_EXTENSIONS.includes(ext) || IGNORE_EXTENSIONS.includes(fileName))
    ) {
      log("SKIP", `Change ignored for noise file: ${fileName}`);
      continue;
    }

    log(
      "EVENT",
      `${type.toUpperCase()} detected on ${absPath} for session ${sessionId}`,
    );

    // 2. Logic Routing
    if (type === "unlink"|| type === "unlinkDir") {
      handleUnlink(sessionId, absPath, dedupeKey, now);
    } else if (type === "add"|| type === "addDir") {
      handleAdd(sessionId, absPath, now);
    } else if (type === "change") {
      log("QUEUE", `Pushing CHANGE job for: ${path.basename(absPath)}`);
      enqueueIncrementalJob({
        sessionId,
        changeType: "change",
        affectedPath: absPath,
      });
    }
  }
  cleanupMaps();
};

const handleUnlink = (sessionId, absPath, dedupeKey, now) => {
  pendingUnlinks.set(dedupeKey, { timestamp: now, path: absPath, sessionId });

  setTimeout(() => {
    if (pendingUnlinks.has(dedupeKey)) {
      pendingUnlinks.delete(dedupeKey);
      log("QUEUE", `Confirmed DELETE for: ${path.basename(absPath)}`);
      enqueueIncrementalJob({
        sessionId,
        changeType: "unlink",
        affectedPath: absPath,
      });
    }
  }, RENAME_WINDOW_MS + 200);
};

const handleAdd = (sessionId, absPath, now) => {
  let isRename = false;

  for (const [key, oldEvent] of pendingUnlinks.entries()) {
    if (
      oldEvent.sessionId === sessionId &&
      now - oldEvent.timestamp < RENAME_WINDOW_MS
    ) {
      // Pairing found!
      pendingUnlinks.delete(key);
      log(
        "RENAME",
        `Detected: ${path.basename(oldEvent.path)} -> ${path.basename(absPath)}`,
      );

      enqueueIncrementalJob({
        sessionId,
        changeType: "rename",
        affectedPath: absPath,
        oldPath: oldEvent.path,
      });
      isRename = true;
      break;
    }
  }

  if (!isRename) {
    log("QUEUE", `Pushing NEW FILE job for: ${path.basename(absPath)}`);
    enqueueIncrementalJob({
      sessionId,
      changeType: "add",
      affectedPath: absPath,
    });
  }
};

export const stopWatcher = async (watchPath) => {
  const watcher = watchers.get(watchPath);
  if (watcher) {
    await watcher.close();
    watchers.delete(watchPath);
    log("STOP", `Watcher closed for: ${watchPath}`);
  }
};
