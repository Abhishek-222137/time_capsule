import dotenv from "dotenv";
dotenv.config();
import express from "express";
import cors from "cors";
import { createServer } from "http";
import { initWebSocket } from "./src/websocket/ws.server.js";
import scanRoutes from "./src/routes/scan.routes.js";
import { getCompletedSessions } from "./src/controllers/sessionGetter.js";
import { initWatchTargets } from "./src/watch/watchTarget.manager.js";
import { initializeSystemSync } from "./src/utils/onBootSync.js";
import scanAnalysisModule from "./src/routes/scanAnalysis.routes.js"
import optimizationRoutes from "./src/routes/optimization.routes.js";
import { bulkDeleteFiles } from "./src/controllers/delete.controller.js";
import archivalRoutes  from './src/routes/archivalRoutes.js'
import { workerPool } from "./src/services/scanner.pool.js";
import { renameFile } from "./src/controllers/rename.controller.js";

const app = express();
const httpServer = createServer(app);

app.use(
  cors({
    origin: true,
    credentials: true,
  }),
);

initWebSocket(httpServer);
app.use(express.json());

// api routes
app.use("/api/scan", scanRoutes);
app.use("/api/scaninfo", scanAnalysisModule);
app.use("/api/optimization", optimizationRoutes);
app.use("/api/archival",archivalRoutes)
app.delete("/api/files/bulk-delete", bulkDeleteFiles)
app.post("/api/files/rename",renameFile)

app.get("/api/getAllSessions", getCompletedSessions);

// Handle BigInt JSON issue
BigInt.prototype.toJSON = function () {
  return this.toString();
};

const PORT = process.env.PORT || 3000;
const HOST = "0.0.0.0";

const initializeServices = async () => {
  try {
    // Pehle BootSync khatam karo taaki DB aur Disk sync ho jayein
    console.log("Dispatching BootSync Task...");
    // await workerPool.run({ taskType: "START_BOOT_SYNC" });
    console.log("BootSync Task Completed.");

    //Fir Watcher shuru karo
    console.log("Dispatching Watcher Task...");
    // workerPool.run({ taskType: "START_WATCHER" })
    //   .catch(err => console.error("Watcher Task Failed:", err));

  } catch (err) {     
    console.error("Worker Initialization Error:", err); 
  }
};         
   
   
     
const startServer = async () => {
  try {
    
    httpServer.listen(PORT, HOST, () => {
      console.log(`Server running on http://localhost:${PORT}`);
      // initializeSystemSync();
      initWatchTargets();

      initializeServices(); 
    });
  } catch (error) {
    console.log("Server Startup failed", error.message);
    process.exit(1);
  }
};
startServer();
  